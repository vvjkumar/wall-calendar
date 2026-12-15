import { DOW, MONTHS, addDays, dateKey, monthGrid, sameDay } from '../lib/dates';

interface Props {
  view: { y: number; m: number }; today: Date; selected: Date; counts: Map<string, number>;
  onPick: (d: Date) => void; onNav: (delta: number) => void; onToday: () => void;
}

/** The month. Tap a day and the list below jumps to it. Always six rows, so the list under it never moves when the month changes. */
export function Calendar({ view, today, selected, counts, onPick, onNav, onToday }: Props) {
  const base = monthGrid(view.y, view.m);
  const cells = base.length < 42 ? [...base, ...Array.from({ length: 42 - base.length }, (_, i) => addDays(base[base.length - 1], i + 1))] : base;
  const away = !sameDay(selected, today) || view.m !== today.getMonth() || view.y !== today.getFullYear();
  return (
    <section className="card wl-card wl-cal" aria-label="Calendar">
      <div className="wl-h">
        <h2 className="h3">{MONTHS[view.m]} {view.y}</h2>
        <div className="row" style={{ gap: 4 }}>
          {away && <button className="chip wl-today" type="button" onClick={onToday}>Today</button>}
          <button className="icon-btn" type="button" aria-label="Previous month" onClick={() => onNav(-1)}><i className="ri-arrow-left-s-line" aria-hidden="true" /></button>
          <button className="icon-btn" type="button" aria-label="Next month" onClick={() => onNav(1)}><i className="ri-arrow-right-s-line" aria-hidden="true" /></button>
        </div>
      </div>
      <div className="wl-mhead">{DOW.map(d => <span key={d}>{d}</span>)}</div>
      <div className="wl-mgrid wl-mgrid6">
        {cells.map(d => {
          const n = counts.get(dateKey(d)) ?? 0;
          const cls = ['wl-d', d.getMonth() !== view.m && 'out', sameDay(d, today) && 'today'].filter(Boolean).join(' ');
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
