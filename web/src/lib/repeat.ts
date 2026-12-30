// Repeat rules. Shared: the server (server/app.ts, server/google.ts) uses the same date math as the picker, so keep this free of browser code.
import type { Repeat } from './types';
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const nth = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;

export const FREQS: Repeat['freq'][] = ['daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly'];
export const onWeekdays = (f?: string) => f === 'weekly' || f === 'biweekly';
export const onMonthDay = (f?: string) => f === 'monthly' || f === 'quarterly';
/** Skips weeks or months, so it needs a date (`from`) to say which ones count. */
export const skips = (f?: string) => f === 'biweekly' || f === 'quarterly';
/** Needs `from` to be worked out at all. */
export const needsFrom = (f?: string) => skips(f) || f === 'yearly';

/* Days are YYYY-MM-DD keys, worked out in UTC so daylight saving never shifts one. */
const parse = (k: string) => new Date(`${k}T00:00:00Z`), key = (d: Date) => d.toISOString().slice(0, 10);
const daysIn = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
const week = (d: Date) => Math.floor((+d / 864e5 + 4) / 7); // weeks run Sunday to Saturday
const month = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth();
export const weekdayOf = (k: string) => parse(k).getUTCDay();
export const monthDayOf = (k: string) => parse(k).getUTCDate();
/** The Saturday that ends the week a day is in. */
export const endOfWeek = (k: string) => { const d = parse(k); d.setUTCDate(d.getUTCDate() + 6 - d.getUTCDay()); return key(d); };

function fits(r: Repeat, d: Date) {
  if (r.freq === 'daily') return true;
  if (onWeekdays(r.freq)) return r.days.includes(d.getUTCDay()) && (r.freq === 'weekly' || !r.from || (week(d) - week(parse(r.from))) % 2 === 0);
  if (r.freq === 'yearly') { const f = parse(r.from!); return d.getUTCMonth() === f.getUTCMonth() && d.getUTCDate() === Math.min(f.getUTCDate(), daysIn(d)); } // 29 February: the 28th in other years
  return d.getUTCDate() === Math.min(r.days[0], daysIn(d)) && (r.freq === 'monthly' || !r.from || (month(d) - month(parse(r.from))) % 3 === 0);
}
export const fallsOn = (r: Repeat, day: string) => fits(r, parse(day));
/** The first day the rule falls on, later than `after`. */
export function nextAfter(r: Repeat, after: string) {
  const d = parse(after);
  for (let i = 0; i < 400; i++) { d.setUTCDate(d.getUTCDate() + 1); if (fits(r, d)) return key(d); }
  return key(d);
}
/** The dates a rule that skips weeks or months could next fall on, one for each choice of week or month. */
export function nextChoices(r: Repeat, today: string) {
  if (!skips(r.freq)) return [];
  const t = parse(today);
  return [0, 1, 2].slice(0, r.freq === 'biweekly' ? 2 : 3).map(i => {
    const from = r.freq === 'biweekly' ? new Date(+t + i * 7 * 864e5) : new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + i, 1));
    return nextAfter({ ...r, from: key(from) }, today);
  }).sort();
}
/** An event's rule follows its own date: that weekday is always one of the days, and monthly means that day of the month. */
export function repeatFrom(r: Repeat, date: string): Repeat {
  return {
    freq: r.freq,
    days: onWeekdays(r.freq) ? [...new Set([...r.days, weekdayOf(date)])].sort((a, b) => a - b) : onMonthDay(r.freq) || r.freq === 'yearly' ? [monthDayOf(date)] : [],
    ...(needsFrom(r.freq) ? { from: date } : {}),
  };
}
/** The same rule for Google Calendar. Days 29 to 31 fall on the last day of shorter months, as they do for tasks. */
export function toRRule(r: Repeat) {
  if (r.freq === 'daily') return 'RRULE:FREQ=DAILY';
  if (onWeekdays(r.freq)) return `RRULE:FREQ=WEEKLY;${r.freq === 'biweekly' ? 'INTERVAL=2;' : ''}WKST=SU;BYDAY=${r.days.map(d => DAY[d].slice(0, 2).toUpperCase()).join(',')}`;
  if (r.freq === 'yearly') return `RRULE:FREQ=YEARLY${r.from!.endsWith('-02-29') ? ';BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1' : ''}`; // otherwise the event's own date says it
  const n = r.days[0], on = n <= 28 ? `${n}` : n === 31 ? '-1' : `${Array.from({ length: n - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1`;
  return `RRULE:FREQ=MONTHLY;${r.freq === 'quarterly' ? 'INTERVAL=3;' : ''}BYMONTHDAY=${on}`;
}

/** Reads a Google Calendar rule back, given the series' first date. 'other': richer than Homeboard can say, such as "the second Tuesday". */
export function fromRRule(lines: string[], date: string): Repeat | 'other' {
  const line = lines.find(l => l.startsWith('RRULE:'));
  if (!line) return 'other';
  const p = Object.fromEntries(line.slice(6).split(';').map(x => x.split('=')));
  const every = `${p.FREQ} ${p.INTERVAL ?? 1}`;
  const freq = ({ 'DAILY 1': 'daily', 'WEEKLY 1': 'weekly', 'WEEKLY 2': 'biweekly', 'MONTHLY 1': 'monthly', 'MONTHLY 3': 'quarterly', 'YEARLY 1': 'yearly' } as Record<string, Repeat['freq']>)[every];
  if (!freq) return 'other';
  const days = onWeekdays(freq) && p.BYDAY ? String(p.BYDAY).split(',').map(d => DAY.findIndex(n => n.slice(0, 2).toUpperCase() === d)) : [];
  if (days.includes(-1)) return 'other';
  const rule = repeatFrom({ freq, days }, date);
  // It is one of ours only if writing it again gives the same thing (ignoring where it ends, and what Google leaves unsaid).
  const parts = (r: string) => r.slice(6).split(';').filter(x => !/^(COUNT|UNTIL|WKST|INTERVAL=1$)/.test(x));
  const ours = parts(toRRule(rule)), theirs = parts(line);
  const bare = !/;BY(MONTHDAY|MONTH|SETPOS)=/.test(line); // no day given: it follows the first date
  const unsaid = (x: string) => (x.startsWith('BYDAY=') && onWeekdays(freq)) || (bare && /^BY(MONTHDAY|MONTH|SETPOS)=/.test(x));
  const same = theirs.every(x => ours.includes(x) || (onWeekdays(freq) && x.startsWith('BYDAY='))) && ours.every(x => theirs.includes(x) || unsaid(x));
  return same ? rule : 'other';
}

/** "Every day", "Every Mon and Thu", "Every other week on Mon", "Monthly on the 15th", "Every 3 months on the 15th", "Every year on June 9" */
export function describeRepeat(r?: Repeat | null) {
  if (!r) return '';
  if (r.freq === 'daily') return 'Every day';
  if (r.freq === 'yearly') return `Every year on ${parse(r.from!).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}`;
  if (onMonthDay(r.freq)) return `${r.freq === 'quarterly' ? 'Every 3 months' : 'Monthly'} on the ${nth(r.days[0] ?? 1)}`;
  const d = [...r.days].sort((a, b) => a - b).map(n => DAY[n]);
  const list = d.length > 1 ? `${d.slice(0, -1).join(', ')} and ${d[d.length - 1]}` : d[0];
  if (r.freq === 'biweekly') return `Every other week on ${list}`;
  if (d.length === 7) return 'Every day';
  if (d.length === 5 && !r.days.includes(0) && !r.days.includes(6)) return 'Every weekday';
  return `Every ${list}`;
}
