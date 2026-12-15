import type { Repeat } from './types';
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const nth = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;

/** "Every day", "Every Mon and Thu", "Monthly on the 15th" */
export function describeRepeat(r?: Repeat | null) {
  if (!r) return '';
  if (r.freq === 'daily') return 'Every day';
  if (r.freq === 'monthly') return `Monthly on the ${nth(r.days[0] ?? 1)}`;
  const d = [...r.days].sort((a, b) => a - b).map(n => DAY[n]);
  if (d.length === 7) return 'Every day';
  if (d.length === 5 && !r.days.includes(0) && !r.days.includes(6)) return 'Every weekday';
  return `Every ${d.length > 1 ? `${d.slice(0, -1).join(', ')} and ${d[d.length - 1]}` : d[0]}`;
}
