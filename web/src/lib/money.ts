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

/** The time if it was today, otherwise the date too. */
export function whenText(iso: string, now: Date) {
  const d = new Date(iso);
  return sameDay(d, now) ? fmtTime(d) : `${fmtShort(d)}, ${fmtTime(d)}`;
}
