import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './testing.js';
import type { Car, Cars } from '../web/src/lib/types.js';

let app: Awaited<ReturnType<typeof startApp>>, query: typeof import('./db.js').query, token = '';
const send = (method: string, path: string, headers: Record<string, string>, body?: unknown) =>
  fetch(app.url + path, { method, headers: { ...headers, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const user = () => ({ cookie: app.userCookie }), wall = () => ({ cookie: app.displayCookie });
const report = (cars: unknown, t = token) => send('POST', '/api/cars/readings', t ? { authorization: `Bearer ${t}` } : {}, { cars });
const state = async () => (await (await send('GET', '/api/cars', wall())).json()) as Cars;
const car = async (): Promise<Car> => (await state()).cars[0];
const newToken = async () => ((await (await send('POST', '/api/cars/token', user())).json()) as { token: string }).token;

before(async () => { app = await startApp(); ({ query } = await import('./db.js')); });
after(() => app.close());
beforeEach(async () => { await query('delete from cars'); token = await newToken(); });

test('readings need a valid token', async () => {
  assert.equal((await report([{ id: '1' }], '')).status, 401);
  assert.equal((await report([{ id: '1' }], 'wrong')).status, 401);
  assert.equal((await send('POST', '/api/cars/readings', user(), { cars: [{ id: '1' }] })).status, 401, 'being signed in is not enough');
  const old = token; token = await newToken();
  assert.equal((await report([{ id: '1' }], old)).status, 401, 'a replaced token stops at once');
  assert.equal((await report([{ id: '1' }])).status, 200);
});
test('the token opens nothing else, and is not stored as it is', async () => {
  for (const p of ['/api/state', '/api/cars', '/api/money?today=2026-12-26']) assert.equal((await send('GET', p, { authorization: `Bearer ${token}` })).status, 401, p);
  assert.ok(!JSON.stringify(await query('select * from car_tokens')).includes(token));
});
test('a display can look but not create or remove a token', async () => {
  assert.equal((await send('POST', '/api/cars/token', wall())).status, 403);
  assert.equal((await send('DELETE', '/api/cars/token', wall())).status, 403);
  assert.equal((await state()).connected, true);
});
test('a full reading is stored', async () => {
  const reportedAt = new Date(Date.now() - 60e3).toISOString();
  await report([{ id: '1', name: 'Blue', battery: 80, rangeKm: 401.6, charging: 'Charging', state: 'charging', pluggedIn: true, reportedAt }]);
  const { receivedAt, ...c } = await car();
  assert.deepEqual(c, { id: '1', name: 'Blue', battery: 80, rangeKm: 401.6, charging: 'Charging', state: 'charging', pluggedIn: true, reportedAt });
  assert.ok(Date.now() - +new Date(receivedAt) < 5000);
});
test('a missing field keeps the stored value', async () => {
  await report([{ id: '1', battery: 80 }]); await report([{ id: '1', state: 'asleep' }]);
  assert.equal((await car()).battery, 80);
  assert.equal((await car()).state, 'asleep');
});
test('without reportedAt the reading is not made to look fresh', async () => {
  const reportedAt = new Date(Date.now() - 3600e3).toISOString();
  await report([{ id: '1', battery: 80, reportedAt }]);
  await query("update cars set received_at = now() - interval '1 hour'");
  await report([{ id: '1', battery: 80 }]);
  assert.equal((await car()).reportedAt, reportedAt);
  assert.ok(Date.now() - +new Date((await car()).receivedAt) < 5000);
});
test('bad values are refused and nothing is stored', async () => {
  const ahead = new Date(Date.now() + 3600e3).toISOString();
  for (const bad of [[{ id: '1', battery: 140 }], [{ id: '1', battery: '80' }], [{ id: '1', rangeKm: -5 }], [{ id: '1', reportedAt: ahead }], [{ id: '1', reportedAt: 'soon' }], [{ battery: 5 }], [{ id: '1' }, { id: '2', battery: -1 }], Array.from({ length: 11 }, (_, i) => ({ id: String(i) })), 'x', [null]])
    assert.equal((await report(bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  assert.deepEqual((await state()).cars, []);
});
test('disconnecting removes the token and the cars', async () => {
  await report([{ id: '1', battery: 80 }]);
  assert.equal((await send('DELETE', '/api/cars/token', user())).status, 200);
  assert.deepEqual(await state(), { connected: false, cars: [] });
  assert.equal((await report([{ id: '1' }])).status, 401);
});
