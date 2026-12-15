import { addDays, dateKey, DOW, fmtShort } from '../lib/dates';
import { describe, icon, type Wx } from '../lib/weather';

/** The week's weather, one row a day, with a bar for how warm it gets. Sits in the middle column; more widgets (car and home charge) go beside it later. */
export function WeekWeather({ wx, today, hasPlace, onSetup }: { wx: Wx | null; today: Date; hasPlace: boolean; onSetup: () => void }) {
  const list = Array.from({ length: 7 }, (_, i) => addDays(today, i)).map(d => ({ d, w: wx?.days[dateKey(d)] }));
  const known = list.filter(x => x.w);
  const lo = Math.min(...known.map(x => x.w!.lo)), hi = Math.max(...known.map(x => x.w!.hi)), span = Math.max(1, hi - lo);
  return (
    <section className="card wl-card wl-wk" aria-label="Weather this week">
      <div className="wl-h"><div><h2 className="h3">This week</h2><p className="small muted">{fmtShort(list[0].d)} to {fmtShort(list[6].d)}</p></div></div>
      {!hasPlace ? (
        <div className="wl-empty">Choose a city to see the week.<br /><button className="btn secondary sm" type="button" onClick={onSetup} style={{ marginTop: 12 }}>Choose a city</button></div>
      ) : !wx ? <div className="wl-empty">Loading the forecast…</div> : (
        <div className="wl-wk-rows">
          {list.map(({ d, w }, i) => (
            <div className={`wl-wk-row${i === 0 ? ' today' : ''}`} key={dateKey(d)}>
              <div className="wl-wk-day"><b>{i === 0 ? 'Today' : DOW[d.getDay()]}</b><small>{fmtShort(d)}</small></div>
              {w ? (
                <>
                  <i className={`${icon(w.code)} wl-wk-ic`} aria-hidden="true" />
                  <div className="wl-wk-cond"><span>{describe(w.code)}</span><small className={w.pop ? 'rain' : ''}>{w.pop ? `${w.pop}% rain` : 'Dry'}</small></div>
                  <div className="wl-wk-t"><span>{w.lo}&deg;</span>
                    <span className="wl-wk-bar" aria-hidden="true"><i style={{ left: `${((w.lo - lo) / span) * 100}%`, right: `${100 - ((w.hi - lo) / span) * 100}%` }} /></span>
                    <b>{w.hi}&deg;</b></div>
                </>
              ) : <span className="wl-none" style={{ gridColumn: '2 / -1' }}>No forecast yet</span>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
