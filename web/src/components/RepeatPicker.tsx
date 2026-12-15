import type { Repeat } from '../lib/types';
import { describeRepeat } from '../lib/repeat';

const FREQ: [Repeat['freq'] | null, string][] = [[null, 'Never'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'], NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Make a task come back: every day, on chosen days of the week, or on a day each month. A new one appears when it falls due. */
export function RepeatPicker({ value, onChange }: { value: Repeat | null; onChange: (r: Repeat | null) => void }) {
  const now = new Date();
  const set = (f: Repeat['freq'] | null) => {
    if (!f) return onChange(null);
    if (value?.freq === f) return;
    onChange({ freq: f, days: f === 'weekly' ? [now.getDay()] : f === 'monthly' ? [now.getDate()] : [] });
  };
  const toggle = (d: number) => {
    if (!value) return;
    const has = value.days.includes(d);
    if (has && value.days.length === 1) return; // at least one day
    onChange({ ...value, days: has ? value.days.filter(x => x !== d) : [...value.days, d] });
  };
  return (
    <div className="rp">
      <div className="wl-who" role="group" aria-label="Repeat">
        {FREQ.map(([k, l]) => <button key={l} className="chip" type="button" aria-pressed={(value?.freq ?? null) === k} onClick={() => set(k)}>{k && <i className="ri-repeat-line" aria-hidden="true" />}{l}</button>)}
      </div>
      {value?.freq === 'weekly' && (
        <div className="rp-days" role="group" aria-label="On these days">
          {LETTERS.map((l, d) => <button key={d} type="button" aria-pressed={value.days.includes(d)} aria-label={NAMES[d]} onClick={() => toggle(d)}>{l}</button>)}
        </div>
      )}
      {value?.freq === 'monthly' && (
        <label className="rp-dom"><span>On day</span>
          <input className="input" type="number" min={1} max={31} inputMode="numeric" value={value.days[0] ?? 1} onChange={e => onChange({ ...value, days: [Math.min(31, Math.max(1, Number(e.target.value) || 1))] })} />
        </label>
      )}
      {value && <p className="small muted rp-sum">{describeRepeat(value)}. A new copy appears on the day, if the last one is done.</p>}
    </div>
  );
}
