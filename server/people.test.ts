import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './testing.js';

let app: Awaited<ReturnType<typeof startApp>>, query: typeof import('./db.js').query;
before(async () => { app = await startApp(); ({ query } = await import('./db.js')); });
after(() => app.close());
const send = (method: string, path: string, cookie: string, body: unknown) => fetch(app.url + path, { method, headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('a wall display cannot let anyone sign in', async () => {
  assert.equal((await send('POST', '/api/people', app.displayCookie, { name: 'Guest', email: 'guest@example.com' })).status, 403);
  const { id } = (await (await send('POST', '/api/people', app.displayCookie, { name: 'Maya', email: '' })).json()) as { id: string };
  assert.equal((await send('PATCH', `/api/people/${id}`, app.displayCookie, { email: 'guest@example.com' })).status, 403);
  assert.equal((await send('PATCH', `/api/people/${id}`, app.displayCookie, { name: 'Maya V' })).status, 200);
  assert.deepEqual((await query('select name, email from people')), [{ name: 'Maya V', email: null }]);
});
test('a signed-in person can', async () => {
  const { id } = (await (await send('POST', '/api/people', app.userCookie, { name: 'Sam', email: 'Sam@Example.com' })).json()) as { id: string };
  assert.equal((await query('select email from people where id = $1', [id]))[0].email, 'sam@example.com');
});
