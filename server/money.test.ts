import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './testing.js';
import type { Money } from '../web/src/lib/types.js';

let app: Awaited<ReturnType<typeof startApp>>, query: typeof import('./db.js').query;
before(async () => { app = await startApp(); ({ query } = await import('./db.js')); }); // no Plaid keys, so nothing is refreshed
after(() => app.close());

const get = (path: string) => fetch(app.url + path, { headers: { cookie: app.displayCookie } });
const money = async (today = '2026-12-31') => (await (await get(`/api/money?today=${today}`)).json()) as Money;
const bank = (id: string, status = 'ok', synced: string | null = '2026-12-30T10:00:00Z') =>
  query('insert into plaid_items (id, access_enc, name, status, synced_at, checked_at) values ($1, $2, $1, $3, $4, now())', [id, 'x', status, synced]);
const account = (id: string, item: string, type: string, current: number | null, currency = 'USD', counted = true) =>
  query('insert into plaid_accounts (id, item_id, name, mask, type, current, currency, counted) values ($1, $2, $1, $3, $4, $5, $6, $7)', [id, item, '1234', type, current, currency, counted]);
let n = 0;
const txn = (acct: string, amount: number, category: string | null = 'FOOD_AND_DRINK', detail: string | null = null, date = '2026-12-10', currency = 'USD') =>
  query('insert into plaid_transactions (id, account_id, date, amount, currency, category, detail) values ($1, $2, $3, $4, $5, $6, $7)', [`t${++n}`, acct, date, amount, currency, category, detail]);

beforeEach(async () => { await query('delete from plaid_items'); });

test('spend: refunds subtract; pay, transfers and card payments are skipped; loans count', async () => {
  await bank('b'); await account('card', 'b', 'credit', 0); await account('chk', 'b', 'depository', 0);
  await txn('card', 100); await txn('card', -30, 'GENERAL_MERCHANDISE'); await txn('chk', -2000, 'INCOME'); await txn('chk', 500, 'TRANSFER_OUT'); await txn('chk', -75, 'TRANSFER_IN');
  await txn('chk', 400, 'LOAN_PAYMENTS', 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT'); await txn('chk', 1200, 'LOAN_PAYMENTS', 'LOAN_PAYMENTS_MORTGAGE_PAYMENT'); await txn('chk', 10.25, null);
  assert.deepEqual((await money()).spent, [{ currency: 'USD', value: 1280.25 }]);
});
test('spend: a loan paid out to you is not a refund', async () => {
  await bank('b'); await account('chk', 'b', 'depository', 0); await txn('chk', 40); await txn('chk', -5000, 'LOAN_DISBURSEMENTS', 'LOAN_DISBURSEMENTS_PERSONAL');
  assert.deepEqual((await money()).spent, [{ currency: 'USD', value: 40 }]);
});
test('an account the bank no longer shares is left out everywhere', async () => {
  await bank('b'); await account('card', 'b', 'credit', 500); await txn('card', 40); await query("update plaid_accounts set gone = true where id = 'card'");
  const m = await money();
  assert.deepEqual([m.cards, m.spent, m.accounts], [[], [], []]);
});
test('figures are dated by the bank, not by when Homeboard asked', async () => {
  await bank('b'); await account('card', 'b', 'credit', 5); await query("update plaid_items set bank_at = '2026-12-26T09:00:00Z'");
  const m = await money();
  assert.equal(m.asOf, '2026-12-26T09:00:00.000Z');
  assert.equal(m.banks[0].syncedAt, '2026-12-26T09:00:00.000Z');
});
test('spend: only this month', async () => {
  await bank('b'); await account('card', 'b', 'credit', 0);
  for (const [d, a] of [['2026-11-30', 1], ['2026-12-01', 10], ['2026-12-31', 100], ['2027-01-01', 1000]] as const) await txn('card', a, 'FOOD_AND_DRINK', null, d);
  const m = await money();
  assert.deepEqual(m.spent, [{ currency: 'USD', value: 110 }]);
  assert.equal(m.month, '2026-12');
});
test('spend: an uncounted account and an investment account are left out', async () => {
  await bank('b'); await account('off', 'b', 'credit', 0, 'USD', false); await account('inv', 'b', 'investment', 0);
  await txn('off', 50); await txn('inv', 60);
  assert.deepEqual((await money()).spent, []);
});
test('cards: uncounted cards are left out and a card in credit subtracts', async () => {
  await bank('b'); await account('a', 'b', 'credit', 500); await account('b1', 'b', 'credit', -20); await account('c', 'b', 'credit', 300, 'USD', false); await account('d', 'b', 'depository', 900); await account('e', 'b', 'credit', null);
  assert.deepEqual((await money()).cards, [{ currency: 'USD', value: 480 }]);
});
test('currencies are never added together', async () => {
  await bank('b'); await account('ca', 'b', 'credit', 5, 'CAD'); await account('us', 'b', 'credit', 10);
  assert.deepEqual((await money()).cards, [{ currency: 'USD', value: 10 }, { currency: 'CAD', value: 5 }]);
});
test('spend is not ready while a counted bank is still fetching', async () => {
  await bank('b'); await account('a', 'b', 'credit', 5);
  assert.equal((await money()).spentReady, true);
  await bank('new', 'pending', null); await account('n', 'new', 'credit', 5);
  assert.equal((await money()).spentReady, false);
});
test('a bank needing sign-in still gives its last totals, dated by the oldest bank', async () => {
  await bank('b'); await account('a', 'b', 'credit', 5); await bank('old', 'login', '2026-12-20T10:00:00Z'); await account('o', 'old', 'credit', 7);
  const m = await money();
  assert.deepEqual(m.cards, [{ currency: 'USD', value: 12 }]);
  assert.equal(m.asOf, '2026-12-20T10:00:00.000Z');
  assert.equal(m.banks.find(b => b.id === 'old')!.status, 'login');
});
test('no transaction and no token reaches the browser', async () => {
  await bank('b'); await account('a', 'b', 'credit', 5); await txn('a', 12.34);
  const m = await money();
  assert.deepEqual(Object.keys(m).sort(), ['accounts', 'asOf', 'banks', 'cards', 'configured', 'month', 'spent', 'spentReady']);
  assert.deepEqual(Object.keys(m.banks[0]).sort(), ['id', 'name', 'status', 'syncedAt']);
  assert.deepEqual(Object.keys(m.accounts[0]).sort(), ['balance', 'bankId', 'counted', 'duplicate', 'id', 'mask', 'name', 'type']);
});
test('it needs a date and a sign-in', async () => {
  assert.equal((await get('/api/money?today=soon')).status, 400);
  assert.equal((await fetch(`${app.url}/api/money?today=2026-12-31`)).status, 401);
});
