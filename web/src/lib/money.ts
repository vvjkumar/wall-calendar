import { fmtShort, fmtTime, sameDay } from './dates.js';
import type { Amount, Money } from './types.js';

function amount({ currency, value }: Amount) {
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value); } catch { return `${value.toFixed(2)} ${currency}`; } // points and the like
}
/** Different currencies are listed side by side, never added up. */
export const amounts = (a: Amount[]) => (a.length ? a.map(amount).join(' + ') : amount({ currency: 'USD', value: 0 }));

export type SpendView = { kind: 'none' } | { kind: 'waiting' } | { kind: 'value'; text: string };
/** What the spending widget can honestly say: nothing connected, still fetching, or a figure. */
export function spendView(m: Money): SpendView {
  if (!m.spentReady) return { kind: 'waiting' };
  if (!m.accounts.some(a => a.counted)) return { kind: 'none' };
  return { kind: 'value', text: amounts(m.spent) };
}

export type CardsView = SpendView | { kind: 'unknown' };
/** The same for the card balance: $0.00 only when the cards really add up to nothing. */
export function cardsView(m: Money): CardsView {
  const cards = m.accounts.filter(a => a.counted && a.type === 'credit');
  if (!cards.length) return { kind: m.banks.some(b => b.status === 'pending' && !m.accounts.some(a => a.bankId === b.id)) ? 'waiting' : 'none' };
  if (cards.every(a => !a.balance)) return { kind: 'unknown' };
  return { kind: 'value', text: amounts(m.cards) };
}

/** The time if it was today, otherwise the date too. */
export function whenText(iso: string, now: Date) {
  const d = new Date(iso);
  return sameDay(d, now) ? fmtTime(d) : `${fmtShort(d)}, ${fmtTime(d)}`;
}
