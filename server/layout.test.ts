import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './testing.js';
import { DEFAULT_LAYOUT } from '../web/src/lib/widgets.js';

let app: Awaited<ReturnType<typeof startApp>>;
before(async () => { app = await startApp(); });
after(() => app.close());

const saved = async () => ((await (await fetch(`${app.url}/api/state`, { headers: { cookie: app.displayCookie } })).json()) as any).settings.layout;
const put = (layout: unknown) => fetch(`${app.url}/api/settings`, { method: 'PUT', headers: { cookie: app.displayCookie, 'content-type': 'application/json' }, body: JSON.stringify({ layout }) });
const one = [DEFAULT_LAYOUT[4]];

test('layout: null at first, saved, emptied, then reset', async () => {
  assert.equal(await saved(), null);
  assert.equal((await put(one)).status, 200);
  assert.deepEqual(await saved(), one);
  await put([]);
  assert.deepEqual(await saved(), []);
  await put(null);
  assert.equal(await saved(), null);
});
test('a bad layout is refused and the saved one stays', async () => {
  await put(one);
  assert.equal((await put('x')).status, 400);
  assert.deepEqual(await saved(), one);
});
