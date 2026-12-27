import test from 'node:test';
import assert from 'node:assert/strict';
import { amounts, cardsView, spendView, whenText } from './money.js';
import type { Money, MoneyAccount } from './types.js';

const usd = (value: number) => ({ currency: 'USD', value });
const acct = (counted: boolean): MoneyAccount => ({ id: 'a', bankId: 'b', name: 'Card', mask: '1', type: 'credit', balance: usd(1), counted, duplicate: false });
const m = (more: Partial<Money> = {}): Money => ({ configured: true, month: '2026-12', cards: [], spent: [usd(12.5)], spentReady: true, asOf: null, banks: [{ id: 'b', name: 'B', status: 'ok', syncedAt: null }], accounts: [acct(true)], ...more });

test('amounts', () => {
  assert.equal(amounts([usd(1234.56)]), '$1,234.56');
  assert.equal(amounts([usd(10), { currency: 'CAD', value: 5 }]), '$10.00 + CA$5.00');
  assert.equal(amounts([]), '$0.00');
  assert.equal(amounts([{ currency: 'POINTS', value: 5 }]), '5.00 POINTS');
});
test('spendView says what is missing instead of showing zero', () => {
  assert.deepEqual(spendView(m({ banks: [], accounts: [] })), { kind: 'none' });
  assert.deepEqual(spendView(m({ accounts: [acct(false)] })), { kind: 'none' });
  assert.deepEqual(spendView(m({ spentReady: false })), { kind: 'waiting' });
  assert.deepEqual(spendView(m({ spentReady: false, accounts: [] })), { kind: 'waiting' });
  assert.deepEqual(spendView(m()), { kind: 'value', text: '$12.50' });
});
test('cardsView never says $0 when there is no figure', () => {
  assert.deepEqual(cardsView(m({ cards: [usd(480)] })), { kind: 'value', text: '$480.00' });
  assert.deepEqual(cardsView(m({ cards: [usd(0)] })), { kind: 'value', text: '$0.00' });
  assert.deepEqual(cardsView(m({ banks: [{ id: 'b', name: 'B', status: 'pending', syncedAt: null }], accounts: [] })), { kind: 'waiting' });
  assert.deepEqual(cardsView(m({ accounts: [acct(false)] })), { kind: 'none' });
  assert.deepEqual(cardsView(m({ accounts: [{ ...acct(true), type: 'depository' }] })), { kind: 'none' });
  assert.deepEqual(cardsView(m({ accounts: [{ ...acct(true), balance: null }] })), { kind: 'unknown' });
});
test('whenText gives the time today and the date before that', () => {
  const now = new Date(2026, 11, 26, 16, 0);
  assert.equal(whenText(new Date(2026, 11, 26, 9, 5).toISOString(), now).replace(/\s/g, ' '), '9:05 AM');
  assert.equal(whenText(new Date(2026, 11, 25, 9, 5).toISOString(), now).replace(/\s/g, ' '), 'Dec 25, 9:05 AM');
});
