import { icon, type Wx } from '../lib/weather';

export function Banner({ wx, units, hasPlace, onSetup }: { wx: Wx | null; units: 'f' | 'c'; hasPlace: boolean; onSetup: () => void }) {
  return (
    <section className="card feature wl-w wl-barw" style={{ '--cs': 9, '--rs': 1 } as React.CSSProperties} aria-label="Weather">
      {!hasPlace ? (
        <div className="wl-bar wl-bar-empty">
          <i className="ri-map-pin-line" aria-hidden="true" />
          <div><div className="wl-cond">Where is this wall?</div><div className="wl-sub">Choose a city to see the weather.</div></div>
          <button className="btn primary" type="button" onClick={onSetup}>Choose a city</button>
        </div>
      ) : !wx ? (
        <div className="wl-bar wl-bar-empty"><i className="ri-cloudy-line" aria-hidden="true" /><div className="wl-sub">Loading the forecast…</div></div>
      ) : (
        <div className="wl-bar">
          <div className="wl-bar-now">
            <i className={icon(wx.now.code, wx.now.day)} aria-hidden="true" />
            <span className="wl-bar-t">{wx.now.temp}<sup>&deg;{units.toUpperCase()}</sup></span>
            <div><div className="wl-cond">{wx.condition}</div><div className="wl-sub">High {wx.now.hi} &middot; Low {wx.now.lo} &middot; Feels like {wx.now.feels}</div></div>
          </div>
          <p className="wl-sub wl-bar-sum">{wx.summary}</p>
          <div className="wl-hours" style={{ gridTemplateColumns: `repeat(${wx.hours.length}, minmax(0, 1fr))` }}>
            {wx.hours.map((h, i) => (
              <div key={i} className={`wl-hr${i === 0 ? ' now' : ''}`}><small>{h.label}</small><i className={icon(h.code, h.day)} aria-hidden="true" /><b>{h.temp}&deg;</b></div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
