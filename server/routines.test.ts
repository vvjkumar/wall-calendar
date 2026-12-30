import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './testing.js';

let app: Awaited<ReturnType<typeof startApp>>, query: typeof import('./db.js').query;
before(async () => { app = await startApp(); ({ query } = await import('./db.js')); });
after(() => app.close());
beforeEach(async () => { await query('delete from tasks'); await query('delete from routines'); });

const send = async (method: string, path: string, body?: unknown) => (await (await fetch(app.url + path, { method, headers: { cookie: app.userCookie, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })).json()) as any;
/** The open tasks on a day, as list:title. Looking is what brings repeating tasks up to date. */
const on = async (today: string) => ((await send('GET', `/api/state?today=${today}`)).tasks as any[]).filter(t => !t.done).map(t => `${t.tag}:${t.title}`).sort();
const add = async (today: string, tag: string, repeat: unknown, title = 'Bins') => (await send('POST', '/api/tasks', { title, tag, repeat, today })).id as string;
const openId = async () => (await query('select id from tasks where not done'))[0].id as string;
const tick = async () => send('PATCH', `/api/tasks/${await openId()}`, { done: true });
const wed = { freq: 'weekly', days: [3] };
// December 2026: Sunday 13 and 20, Monday 14, Wednesday 16 and 23

test('it moves from This week to Today on its day', async () => {
  await add('2026-12-14', 'week', wed);
  assert.deepEqual(await on('2026-12-15'), ['week:Bins']);
  assert.deepEqual(await on('2026-12-16'), ['today:Bins']);
});
test('a new week puts it in This week, then its day in Today', async () => {
  await add('2026-12-16', 'today', wed); await tick();
  assert.deepEqual(await on('2026-12-19'), []);
  assert.deepEqual(await on('2026-12-20'), ['week:Bins']);
  assert.deepEqual(await on('2026-12-22'), ['week:Bins'], 'looking again does not add another');
  assert.deepEqual(await on('2026-12-23'), ['today:Bins']);
});
test('added to This week on its own day, it goes to Today', async () => {
  await add('2026-12-16', 'week', wed);
  assert.deepEqual(await on('2026-12-16'), ['today:Bins']);
});
test('done early, it does not come back on the day', async () => {
  await add('2026-12-14', 'week', wed); await tick();
  assert.deepEqual(await on('2026-12-15'), []);
  assert.deepEqual(await on('2026-12-16'), []);
  assert.deepEqual(await on('2026-12-20'), ['week:Bins']); await tick();
  assert.deepEqual(await on('2026-12-23'), []);
});
test('not done, it waits in Today and no second one is added', async () => {
  await add('2026-12-16', 'today', wed);
  assert.deepEqual(await on('2026-12-20'), ['today:Bins']);
  await tick();
  assert.deepEqual(await on('2026-12-21'), ['week:Bins'], 'finished late: this week’s is still to come');
});
test('put back to This week by hand after its day, it stays there', async () => {
  await add('2026-12-14', 'week', wed); await on('2026-12-16');
  await send('PATCH', `/api/tasks/${await openId()}`, { tag: 'week' });
  assert.deepEqual(await on('2026-12-17'), ['week:Bins']);
});
test('several days in a week come one after another', async () => {
  await add('2026-12-14', 'today', { freq: 'weekly', days: [1, 3] }); await tick();
  assert.deepEqual(await on('2026-12-14'), ['week:Bins']);
  assert.deepEqual(await on('2026-12-16'), ['today:Bins']);
});
test('daily tasks appear on the day only', async () => {
  await add('2026-12-14', 'today', { freq: 'daily' }); await tick();
  assert.deepEqual(await on('2026-12-14'), []);
  assert.deepEqual(await on('2026-12-15'), ['today:Bins']);
});
test('if nobody looked for a while, one copy is waiting in Today', async () => {
  await add('2026-12-02', 'today', wed); await tick();
  assert.deepEqual(await on('2026-12-17'), ['today:Bins']);
});
test('deleting one does not bring it straight back', async () => {
  await add('2026-12-14', 'today', wed);
  await send('DELETE', `/api/tasks/${await openId()}?today=2026-12-14`);
  assert.deepEqual(await on('2026-12-14'), []);
  assert.deepEqual(await on('2026-12-16'), []);
  assert.deepEqual(await on('2026-12-20'), ['week:Bins']);
});
test('yearly: in This week when its week comes round, Today on the date', async () => {
  await add('2026-12-30', 'today', { freq: 'yearly', from: '2026-06-09' }, 'Anniversary'); await tick();
  assert.deepEqual(await on('2027-06-05'), []);
  assert.deepEqual(await on('2027-06-06'), ['week:Anniversary']);
  assert.deepEqual(await on('2027-06-09'), ['today:Anniversary']);
});
test('a wall and a phone looking together make one', async () => {
  await add('2026-12-16', 'today', { freq: 'weekly', days: [1, 3] }); await tick();
  await Promise.all(Array.from({ length: 6 }, () => on('2026-12-21')));
  assert.deepEqual(await on('2026-12-21'), ['today:Bins']);
});
