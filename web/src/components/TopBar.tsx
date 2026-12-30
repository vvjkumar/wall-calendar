import { useEffect, useState } from 'react';
import { addDays, dateKey, DOW, fmtShort, fmtTime } from '../lib/dates';
import { icon, type DayWx, type Wx } from '../lib/weather';

const QUIET_MS = 2 * 60_000; // left open, it closes itself
const TRACK = 110; // px between the warmest high and the coldest low
const SURE_DAYS = 10; // days after this are drawn paler

/** Up to 15 days: rain, and each day's low to high drawn on one shared scale. */
function Forecast({ wx, today }: { wx: Wx; today: Date }) {
  const days = Array.from({ length: 15 }, (_, i) => addDays(today, i)).map(d => ({ d, w: wx.days[dateKey(d)] })).filter((x): x is { d: Date; w: DayWx } => !!x.w);
  const top = Math.max(...days.map(x => x.w.hi)), span = top - Math.min(...days.map(x => x.w.lo)) || 1;
  const px = (deg: number) => (deg / span) * TRACK;
  return (
    <section className="tb-fc" id="tb-forecast" aria-label="Forecast">
      <h2>Next {days.length} days</h2>
      <ol>
        {days.map(({ d, w }, i) => (
          <li key={dateKey(d)} className={`${i === 0 ? 'today' : ''}${i >= SURE_DAYS ? ' far' : ''}`}>
            <b>{i === 0 ? 'Today' : DOW[d.getDay()]}</b><small>{fmtShort(d)}</small>
            <i className={icon(w.code)} aria-hidden="true" />
            <span className="tb-pop">{w.pop ? `${w.pop}%` : 'Dry'}</span>
            <div className="tb-track" style={{ height: TRACK + 56 }}>
              <div style={{ top: px(top - w.hi) }}><strong>{w.hi}&deg;</strong><u style={{ height: Math.max(8, px(w.hi - w.lo)) }} /><em>{w.lo}&deg;</em></div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

interface Props { now: Date; today: Date; offline: boolean; wx: Wx | null; hasPlace: boolean; onSetup: () => void; onAdd: () => void; /** Left out where widgets stack and cannot be arranged. */ onLayout?: () => void }

/** The top of the wall: the time, the weather (tap it for the days ahead), and a + that opens the wall's actions. */
export function TopBar({ now, today, offline, wx, hasPlace, onSetup, onAdd, onLayout }: Props) {
  const [open, setOpen] = useState<'menu' | 'forecast' | null>(null);
  const toggle = (what: 'menu' | 'forecast') => setOpen(o => (o === what ? null : what));
  const act = (fn: () => void) => () => { setOpen(null); fn(); };

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    let quiet = setTimeout(close, QUIET_MS);
    const touched = () => { clearTimeout(quiet); quiet = setTimeout(close, QUIET_MS); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('pointerdown', touched); addEventListener('keydown', key);
    return () => { clearTimeout(quiet); removeEventListener('pointerdown', touched); removeEventListener('keydown', key); };
  }, [open]);

  const [clock, half] = fmtTime(now).split(/\s/);
  return (
    <>
      {open && <div className="tb-veil" onClick={() => setOpen(null)} />}
      <header className="tb-slot">
        <div className="tb feature">
          <div className="tb-row">
            <h1 className="tb-time">{clock}<small>{half}</small></h1>
            {offline && <span className="tb-off" title="Showing the last saved view"><i className="ri-wifi-off-line" aria-hidden="true" />Offline</span>}
            {!hasPlace ? (
              <div className="tb-wx tb-none"><i className="ri-map-pin-line" aria-hidden="true" /><span>Choose a city to see the weather.</span><button className="btn secondary sm" type="button" onClick={onSetup}>Choose a city</button></div>
            ) : !wx ? (
              <div className="tb-wx tb-none"><i className="ri-cloudy-line" aria-hidden="true" /><span>Loading the forecast…</span></div>
            ) : (
              <button className="tb-wx" type="button" aria-expanded={open === 'forecast'} aria-controls="tb-forecast" onClick={() => toggle('forecast')}>
                <span className="tb-now"><i className={icon(wx.now.code, wx.now.day)} aria-hidden="true" /><b>{wx.now.temp}&deg;</b><span><strong>{wx.condition}</strong><small>High {wx.now.hi} &middot; Low {wx.now.lo}</small></span></span>
                <span className="tb-hrs">
                  {wx.hours.slice(1).map(h => <span className="tb-hr" key={h.label}><small>{h.label}</small><span><i className={icon(h.code, h.day)} aria-hidden="true" />{h.temp}&deg;</span></span>)}
                </span>
                <i className="ri-arrow-down-s-line tb-chev" aria-hidden="true" />
              </button>
            )}
            <div className="tb-acts">
              <button className="tb-plus" type="button" aria-label={open === 'menu' ? 'Close the menu' : 'Quick add, layout and settings'} aria-expanded={open === 'menu'} onClick={() => toggle('menu')}><i className="ri-add-line" aria-hidden="true" /></button>
              {open === 'menu' && (
                <div className="tb-menu">
                  <button className="tb-act" type="button" onClick={act(onAdd)}><i className="ri-add-circle-line" aria-hidden="true" />Quick add</button>
                  {onLayout && <button className="tb-act" type="button" onClick={act(onLayout)}><i className="ri-layout-masonry-line" aria-hidden="true" />Layout</button>}
                  <button className="tb-act" type="button" onClick={act(onSetup)}><i className="ri-settings-3-line" aria-hidden="true" />Settings</button>
                </div>
              )}
            </div>
          </div>
          {open === 'forecast' && wx && <Forecast wx={wx} today={today} />}
        </div>
      </header>
    </>
  );
}
