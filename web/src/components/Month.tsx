import type { CalEvent } from '../lib/types';
import { DOW, MONTHS, addDays, dateKey, monthGrid, sameDay, startOfWeek } from '../lib/dates';

interface Props {
  view: { y: number; m: number }; today: Date; selected: Date; byDay: Map<string, CalEvent[]>;
  onPick: (d: Date) => void; onNav: (delta: number) => void; onToday: () => void;
}

/** The month. Tap any day and the week beside it switches to the week that day sits in. */
export function Month({ view, today, selected, byDay, onPick, onNav, onToday }: Props) {
  const cells = monthGrid(view.y, view.m);
  const weekStart = startOfWeek(selected), weekEnd = addDays(weekStart, 6);
  const away = !sameDay(startOfWeek(today), weekStart) || view.m !== today.getMonth() || view.y !== today.getFullYear();
  return (
    <section className="card wl-w" style={{ '--cs': 3, '--rs': 3 } as React.CSSProperties} aria-label="Month">
      <div className="wl-h">
        <div><h2 className="h3">{MONTHS[view.m]} {view.y}</h2></div>
        <div className="row" style={{ gap: 4 }}>
          {away && <button className="chip wl-today" type="button" onClick={onToday}>Today</button>}
          <button className="icon-btn" type="button" aria-label="Previous month" onClick={() => onNav(-1)}><i className="ri-arrow-left-s-line" aria-hidden="true" /></button>
          <button className="icon-btn" type="button" aria-label="Next month" onClick={() => onNav(1)}><i className="ri-arrow-right-s-line" aria-hidden="true" /></button>
        </div>
      </div>
      <div className="wl-mhead">{DOW.map(d => <span key={d}>{d}</span>)}</div>
      <div className="wl-mgrid">
        {cells.map(d => {
          const n = byDay.get(dateKey(d))?.length ?? 0;
          const inWeek = d >= weekStart && d <= weekEnd;
          const cls = ['wl-d', d.getMonth() !== view.m && 'out', sameDay(d, today) && 'today', inWeek && 'inweek', inWeek && d.getDay() === 0 && 'wk-start', inWeek && d.getDay() === 6 && 'wk-end'].filter(Boolean).join(' ');
          return (
            <button key={dateKey(d)} type="button" className={cls} aria-pressed={sameDay(d, selected)} onClick={() => onPick(d)}
              aria-label={`${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}, ${n} ${n === 1 ? 'event' : 'events'}`}>
              {d.getDate()}
              <span className="wl-dots">{Array.from({ length: Math.min(n, 3) }, (_, i) => <i key={i} />)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
