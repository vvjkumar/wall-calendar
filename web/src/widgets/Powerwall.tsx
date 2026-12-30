import { batteryStatus, gridText, kw } from '../lib/energy';
import { whenText } from '../lib/money';
import { go } from '../lib/router';
import { useWall } from './context';

/** The Powerwall, with what solar, the house and the grid are doing. */
export function PowerwallWidget() {
  const { now, energy: { energy, stale } } = useWall();
  const home = energy?.home;
  const status = home ? batteryStatus(home, now) : '';
  return (
    <section className="card wl-card mn" aria-label="Home battery">
      <h2 className="mn-t"><i className="ri-battery-2-charge-line" aria-hidden="true" />Home battery</h2>
      {!energy ? <div className="wl-empty">{stale ? 'Cannot reach Homeboard.' : 'Loading…'}</div>
        : !energy.connected ? <div className="wl-empty"><button className="btn secondary sm" type="button" onClick={() => go('/setup')}>Connect your Tesla</button></div>
        : !home ? <div className="wl-empty">Waiting for the first reading from home.</div>
        : (
          <>
            <div className="car-row">
              <div className="mn-fig">{Math.round(home.battery)}%</div>
              <div className="car-say"><b>{status}</b></div>
            </div>
            <div className="car-bar" aria-hidden="true"><i style={{ width: `${home.battery}%` }} /></div>
            {status !== 'Offline' && (
              <dl className="pw-flows">
                <div><dt>Solar</dt><dd>{kw(home.solarW)}</dd></div>
                <div><dt>Home</dt><dd>{kw(home.homeW)}</dd></div>
                <div><dt>Grid</dt><dd>{gridText(home.gridW)}</dd></div>
              </dl>
            )}
            <p className="mn-foot"><span>{stale && 'Offline · '}Updated {whenText(home.receivedAt, now)}</span></p>
          </>
        )}
    </section>
  );
}
