import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadings } from './readings.mjs';

const T = new Date('2026-12-26T12:00:00Z');
const make = () => { const r = createReadings(() => T); return { ...r, say: (topic, value, retained = false, car = 1) => r.onMessage(`teslamate/cars/${car}/${topic}`, value, retained) }; };

test('a reading is gathered from the topics', () => {
  const r = make();
  for (const [t, v] of [['display_name', 'Blue Thunder'], ['battery_level', '88'], ['rated_battery_range_km', '401.63'], ['charging_state', 'Charging'], ['state', 'charging'], ['plugged_in', 'true']]) r.say(t, v);
  assert.deepEqual(r.payload(), { cars: [{ id: '1', name: 'Blue Thunder', battery: 88, rangeKm: 401.63, charging: 'Charging', state: 'charging', pluggedIn: true, reportedAt: T.toISOString() }] });
});
test('values replayed by the broker do not look freshly reported', () => {
  const r = make();
  r.say('battery_level', '88', true);
  assert.deepEqual(r.payload(), { cars: [{ id: '1', battery: 88 }] });
  r.say('battery_level', '87');
  assert.equal(r.payload().cars[0].reportedAt, T.toISOString());
});
test('empty and unreadable values are left out, never sent as zero', () => {
  const r = make();
  r.say('state', 'asleep');
  for (const v of ['', ' ', 'abc']) { r.say('battery_level', v); r.say('rated_battery_range_km', v); }
  r.say('plugged_in', '');
  assert.deepEqual(Object.keys(r.payload().cars[0]).sort(), ['id', 'reportedAt', 'state']);
});
test('where the car is never leaves home', () => {
  const r = make();
  for (const t of ['latitude', 'longitude', 'geofence', 'location', 'vin']) assert.equal(r.say(t, '51.5'), false);
  assert.deepEqual(r.payload(), { cars: [] });
});
test('two cars stay separate', () => {
  const r = make();
  r.say('battery_level', '10', false, 1); r.say('battery_level', '20', false, 2);
  assert.deepEqual(r.payload().cars.map(c => [c.id, c.battery]), [['1', 10], ['2', 20]]);
});
test('it says whether anything changed', () => {
  const r = make();
  assert.equal(r.say('battery_level', '88'), true);
  assert.equal(r.say('battery_level', '88'), false);
  assert.equal(r.onMessage('something/else', '1', false), false);
});
