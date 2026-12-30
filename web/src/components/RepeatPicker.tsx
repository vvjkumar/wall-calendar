import type { Repeat } from '../lib/types';
import { describeRepeat, monthDayOf, needsFrom, nextAfter, nextChoices, onMonthDay, onWeekdays, repeatFrom, skips, weekdayOf } from '../lib/repeat';
import { dateKey, fromKey } from '../lib/dates';

const FREQ: [Repeat['freq'] | null, string][] = [[null, 'Never'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['biweekly', 'Every other week'], ['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly']];
const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'], NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fmt = (k: string) => fromKey(k).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/** Make a task or an event come back. A task counts from today and a new one appears when it falls due; an event (`date` given) counts from its own date. */
/** `unset`: it repeats in a way these choices cannot say, so none of them is lit. */
export function RepeatPicker({ value: raw, onChange, date, unset }: { value: Repeat | null; onChange: (r: Repeat | null) => void; date?: string; unset?: boolean }) {
  const today = dateKey(new Date()), start = date ?? today;
  const value = raw && date ? repeatFrom(raw, date) : raw;
  const set = (f: Repeat['freq'] | null) => {
    if (!f) return onChange(null);
    if (value?.freq === f) return;
    if (f === 'yearly') return emit(repeatFrom({ freq: f, days: [] }, start));
    const days = onWeekdays(f) ? (value && onWeekdays(value.freq) ? value.days : [weekdayOf(start)]) : onMonthDay(f) ? (value && onMonthDay(value.freq) ? value.days : [monthDayOf(start)]) : [];
    emit({ freq: f, days, ...(needsFrom(f) ? { from: start } : {}) });
  };
  // An event's own weekday is added back by repeatFrom, so leave it out here: moving the event then moves that day too.
  const emit = (r: Repeat) => onChange(date && onWeekdays(r.freq) ? { ...r, days: r.days.filter(d => d !== weekdayOf(date)) } : r);
  const toggle = (d: number) => {
    if (!value || (date && d === weekdayOf(date))) return;
    const has = value.days.includes(d);
    if (has && value.days.length === 1) return; // at least one day
    emit({ ...value, days: has ? value.days.filter(x => x !== d) : [...value.days, d] });
  };
  return (
    <div className="rp">
      <div className="wl-who" role="group" aria-label="Repeat">
        {FREQ.map(([k, l]) => <button key={l} className="chip" type="button" aria-pressed={!unset && (value?.freq ?? null) === k} onClick={() => set(k)}>{k && <i className="ri-repeat-line" aria-hidden="true" />}{l}</button>)}
      </div>
      {value && onWeekdays(value.freq) && (
        <div className="rp-days" role="group" aria-label="On these days">
          {LETTERS.map((l, d) => <button key={d} type="button" aria-pressed={value.days.includes(d)} aria-disabled={date && d === weekdayOf(date) ? true : undefined} aria-label={NAMES[d]} onClick={() => toggle(d)}>{l}</button>)}
        </div>
      )}
      {value && !date && onMonthDay(value.freq) && (
        <label className="rp-dom"><span>On day</span>
          <input className="input" type="number" min={1} max={31} inputMode="numeric" value={value.days[0] ?? 1} onChange={e => onChange({ ...value, days: [Math.min(31, Math.max(1, Number(e.target.value) || 1))] })} />
        </label>
      )}
      {value && !date && value.freq === 'yearly' && (
        <label className="rp-dom rp-date"><span>On</span>
          <input className="input" type="date" value={value.from ?? today} onChange={e => { if (e.target.value) onChange(repeatFrom(value, e.target.value)); }} />
        </label>
      )}
      {value && !date && skips(value.freq) && (
        <div className="rp-next"><span>Next one</span>
          <div className="wl-who" role="group" aria-label="Next one">
            {nextChoices(value, today).map(k => <button key={k} className="chip" type="button" aria-pressed={nextAfter(value, today) === k} onClick={() => onChange({ ...value, from: k })}>{fmt(k)}</button>)}
          </div>
        </div>
      )}
      {value && <p className="small muted rp-sum">{describeRepeat(value)}. {date ? 'Tap the event later to change or stop it.' : value.freq === 'daily' ? 'A new one appears each day, once the last is done.' : 'It joins This week when its week starts and moves to Today on the day, once the last one is done.'}</p>}
    </div>
  );
}
