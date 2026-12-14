import type { CalEvent } from './types';
import { addDays, dateKey, fromKey } from './dates';

/** Events grouped by local day. All-day events appear on every day they cover; timed events on the day they start. */
export function groupByDay(events: CalEvent[]) {
  const map = new Map<string, CalEvent[]>();
  const push = (k: string, e: CalEvent) => { const l = map.get(k); if (l) l.push(e); else map.set(k, [e]); };
  for (const e of events) {
    if (e.allDay) {
      const end = fromKey(e.end.slice(0, 10));
      let d = fromKey(e.start.slice(0, 10));
      do { push(dateKey(d), e); d = addDays(d, 1); } while (d < end);
    } else push(dateKey(new Date(e.start)), e);
  }
  for (const l of map.values()) l.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
  return map;
}
