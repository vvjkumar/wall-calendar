import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './testing.js';

type Reply = Record<string, any> | { fail: string };
/** What the stand-in for Plaid answers, by path. A function sees the request body. */
let plaid: Record<string, (body: any) => Reply> = {};
let calls: { path: string; body: any }[] = [];
const real = globalThis.fetch;
globalThis.fetch = (async (url: any, init?: any) => {
  if (!String(url).startsWith('https://sandbox.plaid.com')) return real(url, init);
  const path = new URL(String(url)).pathname, body = JSON.parse(init.body);
  calls.push({ path, body });
  const r = plaid[path](body);
  return 'fail' in r ? Response.json({ error_code: r.fail, error_message: `Plaid says ${r.fail}` }, { status: 400 }) : Response.json(r);
}) as typeof fetch;

let app: Awaited<ReturnType<typeof startApp>>, db: typeof import('./db.js'), P: typeof import('./plaid.js');
before(async () => {
  app = await startApp({ PLAID_CLIENT_ID: 'client', PLAID_SECRET: 'plaid-secret', PLAID_ENV: 'sandbox' });
  db = await import('./db.js'); P = await import('./plaid.js');
});
after(() => { globalThis.fetch = real; return app.close(); });

const account = (id: string, more = {}) => ({ account_id: id, name: 'Gold Card', mask: '1234', type: 'credit', subtype: 'credit card', balances: { current: 500, iso_currency_code: 'USD' }, ...more });
const txn = (id: string, amount: number, more = {}) => ({ transaction_id: id, account_id: 'a1', date: '2026-12-10', amount, iso_currency_code: 'USD', name: 'SECRET SHOP', personal_finance_category: { primary: 'FOOD_AND_DRINK', detailed: 'FOOD_AND_DRINK_COFFEE' }, ...more });
const page = (more = {}) => ({ added: [], modified: [], removed: [], next_cursor: 'end', has_more: false, transactions_update_status: 'HISTORICAL_UPDATE_COMPLETE', ...more });
const row = async (id: string) => (await db.query('select * from plaid_items where id = $1', [id]))[0];
const amounts = async () => Object.fromEntries((await db.query('select id, amount from plaid_transactions order by id')).map(r => [r.id, Number(r.amount)]));
const send = (method: string, path: string, cookie: string, body?: unknown) => real(app.url + path, { method, headers: { cookie, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

beforeEach(async () => {
  await db.query('delete from plaid_items'); calls = [];
  plaid = {
    '/item/public_token/exchange': () => ({ access_token: 'access-sandbox-1', item_id: 'item-1' }),
    '/accounts/get': () => ({ accounts: [account('a1')] }),
    '/transactions/sync': () => page({ added: [txn('t1', 20)] }),
    '/item/get': () => ({ item: {}, status: { transactions: { last_successful_update: '2026-12-22T08:00:00Z' } } }),
    '/item/remove': () => ({ request_id: 'r' }),
    '/link/token/create': () => ({ link_token: 'link-1' }),
  };
});

test('a display cannot connect, sync, change or disconnect a bank', async () => {
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  for (const [m, p] of [['POST', '/api/plaid/link'], ['POST', '/api/plaid/connect'], ['POST', `/api/plaid/items/${id}/sync`], ['DELETE', `/api/plaid/items/${id}`], ['PATCH', '/api/plaid/accounts/a1']])
    assert.equal((await send(m, p, app.displayCookie, m === 'DELETE' ? undefined : {})).status, 403, p);
});
test('a link token never carries the email address', async () => {
  assert.deepEqual(await (await send('POST', '/api/plaid/link', app.userCookie, {})).json(), { token: 'link-1' });
  const { body } = calls[0];
  assert.deepEqual(body.products, ['transactions']);
  assert.ok(!JSON.stringify(body).includes('test@example.com'));
});
test('repairing a bank asks for its own sign-in, with no products', async () => {
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' }); calls = [];
  await P.linkToken('test@example.com', id);
  assert.equal(calls[0].body.access_token, 'access-sandbox-1');
  assert.equal(calls[0].body.products, undefined);
});
test('the access token is stored encrypted, and no shop names are kept', async () => {
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  const { decrypt } = await import('./secure.js');
  const { access_enc } = await row(id);
  assert.ok(!access_enc.includes('access-sandbox-1'));
  assert.equal(decrypt(access_enc), 'access-sandbox-1');
  assert.ok(!JSON.stringify(await db.query('select * from plaid_transactions')).includes('SECRET SHOP'));
});
test('a bank stays connected when its first sync fails', async () => {
  plaid['/accounts/get'] = () => ({ fail: 'INTERNAL_SERVER_ERROR' });
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  assert.equal((await row(id)).status, 'pending');
});
test('sync follows pages and applies changes and removals', async () => {
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  plaid['/transactions/sync'] = b => b.cursor === 'end'
    ? page({ added: [txn('t2', 30), txn('t3', 40)], next_cursor: 'p2', has_more: true })
    : page({ modified: [txn('t2', 35)], removed: [{ transaction_id: 't1' }, { transaction_id: 't3' }], next_cursor: 'end2' });
  await P.syncItem(id);
  assert.deepEqual(await amounts(), { t2: 35 });
  assert.equal((await row(id)).cursor, 'end2');
});
test('a change during paging starts again from the first cursor', async () => {
  let broke = false;
  plaid['/transactions/sync'] = b => {
    if (!b.cursor) return page({ added: [txn('t1', 10)], next_cursor: 'c1', has_more: true });
    if (!broke) { broke = true; return { fail: 'TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION' }; }
    return page({ added: [txn('t2', 20)] });
  };
  await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  assert.deepEqual(calls.filter(c => c.path === '/transactions/sync').map(c => c.body.cursor ?? ''), ['', 'c1', '', 'c1']);
  assert.deepEqual(await amounts(), { t1: 10, t2: 20 });
});
test('a bank that wants a new sign-in keeps its figures', async () => {
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' }), was = await row(id);
  plaid['/accounts/get'] = () => ({ fail: 'ITEM_LOGIN_REQUIRED' });
  await assert.rejects(P.syncItem(id));
  const now = await row(id);
  assert.equal(now.status, 'login');
  assert.deepEqual(now.synced_at, was.synced_at);
  assert.equal(Number((await db.query('select current from plaid_accounts'))[0].current), 500);
  assert.deepEqual(await amounts(), { t1: 20 });
});
test('transactions that are not ready leave the bank pending', async () => {
  plaid['/transactions/sync'] = () => page({ transactions_update_status: 'NOT_READY', next_cursor: '' });
  assert.equal((await row(await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' }))).status, 'pending');
});
test('the same account under a second login starts uncounted, and a choice survives a sync', async () => {
  const first = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  plaid['/accounts/get'] = () => ({ accounts: [account('b1'), account('b2', { mask: '9999' })] });
  plaid['/transactions/sync'] = () => page();
  const second = await P.connect('public-2', { id: 'ins_1', name: 'Test Bank' });
  const rows = await db.query('select id, counted, duplicate from plaid_accounts order by id');
  assert.deepEqual(rows.map(r => [r.id, r.counted, r.duplicate]), [['a1', true, false], ['b1', false, true], ['b2', true, false]]);
  assert.equal((await send('PATCH', '/api/plaid/accounts/b1', app.userCookie, { counted: true })).status, 200);
  await P.syncItem(second);
  assert.equal((await db.query("select counted from plaid_accounts where id = 'b1'"))[0].counted, true);
  assert.notEqual(first, second);
});
test('two screens refreshing together sync a stale bank once', async () => {
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  await P.refreshStale();
  assert.equal(calls.filter(c => c.path === '/accounts/get').length, 1, 'just synced, so not stale');
  await db.query("update plaid_items set checked_at = now() - interval '4 hours' where id = $1", [id]); calls = [];
  await Promise.all([P.refreshStale(), P.refreshStale()]);
  assert.equal(calls.filter(c => c.path === '/accounts/get').length, 1);
});
test('a refresh that fails does not fail the caller', async () => {
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  await db.query("update plaid_items set checked_at = now() - interval '4 hours' where id = $1", [id]);
  plaid['/accounts/get'] = () => ({ fail: 'INSTITUTION_DOWN' });
  await P.refreshStale();
  assert.equal((await row(id)).status, 'error');
});
test('disconnecting tells Plaid first, and keeps the bank if Plaid did not hear', async () => {
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  plaid['/item/remove'] = () => ({ fail: 'INTERNAL_SERVER_ERROR' });
  assert.equal((await send('DELETE', `/api/plaid/items/${id}`, app.userCookie)).status, 502);
  assert.ok(await row(id));
  plaid['/item/remove'] = () => ({ fail: 'ITEM_NOT_FOUND' });
  assert.equal((await send('DELETE', `/api/plaid/items/${id}`, app.userCookie)).status, 200);
  assert.equal(await row(id), undefined);
  assert.deepEqual(await amounts(), {});
});
const accounts = async () => Object.fromEntries((await db.query('select id, counted, duplicate, gone from plaid_accounts order by id')).map(r => [r.id, [r.counted, r.duplicate, r.gone]]));
test('replacing a bank: once the old login goes, its copy counts again', async () => {
  const old = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  plaid['/transactions/sync'] = () => page();
  for (const id of ['b1', 'c1']) { plaid['/accounts/get'] = () => ({ accounts: [account(id)] }); await P.connect('public-2', { id: 'ins_1', name: 'Test Bank' }); }
  await P.disconnect(old);
  assert.deepEqual(await accounts(), { b1: [true, false, false], c1: [false, true, false] }, 'exactly one of the two copies left counts');
});
test('replacing a bank keeps an account the household had left out', async () => {
  const old = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  await db.query("update plaid_accounts set counted = false where id = 'a1'");
  plaid['/accounts/get'] = () => ({ accounts: [account('b1')] }); plaid['/transactions/sync'] = () => page();
  await P.connect('public-2', { id: 'ins_1', name: 'Test Bank' }); await P.disconnect(old);
  assert.deepEqual(await accounts(), { b1: [false, false, false] });
});
test('an account that goes missing and comes back keeps its choice and its spending', async () => {
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  await db.query("update plaid_accounts set counted = false where id = 'a1'");
  plaid['/accounts/get'] = () => ({ accounts: [account('a9', { mask: '9' })] }); plaid['/transactions/sync'] = b => (b.cursor ? page() : page({ added: [txn('t1', 20), txn('t9', 5, { account_id: 'a9' })] }));
  await P.syncItem(id);
  assert.deepEqual(await accounts(), { a1: [false, false, true], a9: [true, false, false] });
  assert.equal((await amounts()).t9, 5, 'a newly shared account brings its earlier spending');
  plaid['/accounts/get'] = () => ({ accounts: [account('a1'), account('a9', { mask: '9' })] });
  await P.syncItem(id);
  assert.deepEqual((await accounts()).a1, [false, false, false]);
  assert.deepEqual(await amounts(), { t1: 20, t9: 5 });
});
test('the date kept is when the bank itself last answered', async () => {
  const id = await P.connect('public-1', { id: 'ins_1', name: 'Test Bank' });
  assert.equal((await row(id)).bank_at.toISOString(), '2026-12-22T08:00:00.000Z');
  plaid['/item/get'] = () => ({ fail: 'INTERNAL_SERVER_ERROR' });
  await P.syncItem(id);
  assert.equal((await row(id)).bank_at.toISOString(), '2026-12-22T08:00:00.000Z', 'not knowing does not make it look newer');
});
