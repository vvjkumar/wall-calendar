import type { CalEvent } from './types';
import { addDays, dateKey, fmtTime, fromKey } from './dates';

/** The last day a timed event is on. One that only runs past midnight stays on the day it starts; one of 24 hours or more is on every day it covers. */
function lastDay(e: CalEvent) {
  const s = new Date(e.start), end = new Date(e.end);
  return dateKey(+end - +s >= 864e5 ? new Date(+end - 1) : s);
}
/** What to show beside an event on a given day: its time, "All day", or on the last of several days "Until 5:00 PM". */
export function timeOn(e: CalEvent, day: string) {
  if (e.allDay) return 'All day';
  if (dateKey(new Date(e.start)) === day) return fmtTime(new Date(e.start));
  return lastDay(e) === day ? `Until ${fmtTime(new Date(e.end))}` : 'All day';
}

/** Events grouped by local day. Events appear on every day they cover; see lastDay for the ones that only run past midnight. */
export function groupByDay(events: CalEvent[]) {
  const map = new Map<string, CalEvent[]>();
  const push = (k: string, e: CalEvent) => { const l = map.get(k); if (l) l.push(e); else map.set(k, [e]); };
  for (const e of events) {
    if (e.allDay) {
      const end = fromKey(e.end.slice(0, 10));
      let d = fromKey(e.start.slice(0, 10));
      do { push(dateKey(d), e); d = addDays(d, 1); } while (d < end);
    } else {
      const last = lastDay(e);
      for (let d = new Date(e.start), k = dateKey(d); k <= last; d = addDays(d, 1), k = dateKey(d)) push(k, e);
    }
  }
  for (const l of map.values()) l.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
  return map;
}
