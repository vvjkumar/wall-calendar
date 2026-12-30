import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './testing.js';
import type { Energy } from '../web/src/lib/types.js';

let app: Awaited<ReturnType<typeof startApp>>, query: typeof import('./db.js').query, token = '';
const send = (method: string, path: string, headers: Record<string, string>, body?: unknown) =>
  fetch(app.url + path, { method, headers: { ...headers, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const report = (body: unknown, t = token) => send('POST', '/api/energy/readings', t ? { authorization: `Bearer ${t}` } : {}, body);
const get = async () => (await (await send('GET', '/api/energy', { cookie: app.displayCookie })).json()) as Energy;
const good = { battery: 82.4, batteryW: -1500, solarW: 4200.7, homeW: 1900, gridW: -800 };

before(async () => { app = await startApp(); ({ query } = await import('./db.js')); });
after(() => app.close());
beforeEach(async () => { await query('delete from energy'); token = ((await (await send('POST', '/api/cars/token', { cookie: app.userCookie })).json()) as any).token; });

test('it takes the same token as the car, and nothing else', async () => {
  assert.equal((await report(good, '')).status, 401);
  assert.equal((await report(good, 'wrong')).status, 401);
  assert.equal((await report(good)).status, 200);
  assert.equal((await send('GET', '/api/energy', { authorization: `Bearer ${token}` })).status, 401);
});
test('the latest reading is kept', async () => {
  assert.deepEqual(await get(), { connected: true, home: null });
  await report(good); await report({ ...good, battery: 81 });
  const { receivedAt, ...home } = (await get()).home!;
  assert.deepEqual(home, { battery: 81, batteryW: -1500, solarW: 4201, homeW: 1900, gridW: -800 });
  assert.ok(Date.now() - +new Date(receivedAt) < 5000);
});
test('a figure Tesla did not give is unknown, not zero or yesterday’s', async () => {
  await report(good); await report({ battery: 50 });
  const home = (await get()).home!;
  assert.deepEqual([home.battery, home.solarW, home.gridW], [50, null, null]);
});
test('bad values are refused', async () => {
  for (const bad of [{}, { battery: 101 }, { battery: -1 }, { battery: '80' }, { battery: 50, solarW: 'x' }, { battery: 50, gridW: 1e9 }, []])
    assert.equal((await report(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await get()).home, null);
});
test('disconnecting forgets the home battery too', async () => {
  await report(good);
  await send('DELETE', '/api/cars/token', { cookie: app.userCookie });
  assert.deepEqual(await get(), { connected: false, home: null });
});
