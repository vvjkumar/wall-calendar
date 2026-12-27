import { useData } from '../data';
import { carStatus, pickCar, rangeText } from '../lib/car';
import { whenText } from '../lib/money';
import { go } from '../lib/router';
import type { Widget } from '../lib/widgets';
import { useWall } from './context';

/** The car's battery, as last reported by TeslaMate at home. */
export function CarWidget({ widget }: { widget: Widget }) {
  const { state: { settings } } = useData();
  const { now, cars: { cars, stale } } = useWall();
  const car = cars && pickCar(cars, widget.config?.carId);
  const status = car && carStatus(car, now), range = car ? rangeText(car.rangeKm, settings.units) : '';
  return (
    <section className="card wl-card mn" aria-label={car ? `${car.name}: battery` : 'Car battery'}>
      <h2 className="mn-t"><i className="ri-car-line" aria-hidden="true" />{car?.name ?? 'Car battery'}</h2>
      {!cars ? <div className="wl-empty">{stale ? 'Cannot reach Homeboard.' : 'Loading…'}</div>
        : !cars.connected ? <div className="wl-empty"><button className="btn secondary sm" type="button" onClick={() => go('/setup')}>Connect your Tesla</button></div>
        : !cars.cars.length ? <div className="wl-empty">Waiting for the first reading from TeslaMate.</div>
        : !car ? <div className="wl-empty">Choose a car: tap the layout button at the top.</div>
        : (
          <>
            <div className="car-row">
              <div className="mn-fig">{car.battery === null ? '–' : `${car.battery}%`}</div>
              <div className="car-say"><b>{status === 'Charging' && <i className="ri-flashlight-line" aria-hidden="true" />}{status}</b>{range && <span>{range}</span>}</div>
            </div>
            <div className="car-bar" aria-hidden="true"><i style={{ width: `${car.battery ?? 0}%` }} /></div>
            <p className="mn-foot"><span>{stale && 'Offline · '}{car.reportedAt ? `Reported ${whenText(car.reportedAt, now)}` : 'No fresh report yet'}</span></p>
          </>
        )}
    </section>
  );
}
