import test from 'node:test';
import assert from 'node:assert/strict';
import { carStatus, pickCar, rangeText } from './car.js';
import type { Car } from './types.js';

const now = new Date('2026-12-26T12:00:00Z');
const car = (more: Partial<Car> = {}): Car => ({ id: '1', name: 'Blue', battery: 70, rangeKm: 380, charging: 'Disconnected', state: 'online', pluggedIn: false, reportedAt: null, receivedAt: now.toISOString(), ...more });
const ago = (min: number) => new Date(+now - min * 60e3).toISOString();

test('range follows the temperature unit', () => {
  assert.equal(rangeText(380, 'f'), '236 mi');
  assert.equal(rangeText(380.4, 'c'), '380 km');
  assert.equal(rangeText(null, 'c'), '');
});
test('status', () => {
  assert.equal(carStatus(car(), now), 'Parked');
  assert.equal(carStatus(car({ state: 'driving' }), now), 'Driving');
  assert.equal(carStatus(car({ state: 'asleep' }), now), 'Asleep');
  assert.equal(carStatus(car({ state: 'asleep', pluggedIn: true, charging: 'Complete' }), now), 'Plugged in');
  assert.equal(carStatus(car({ pluggedIn: true, charging: 'Charging' }), now), 'Charging');
});
test('silence from home beats everything the car last said', () => {
  assert.equal(carStatus(car({ charging: 'Charging', receivedAt: ago(16) }), now), 'TeslaMate offline');
  assert.equal(carStatus(car({ charging: 'Charging', receivedAt: ago(14) }), now), 'Charging');
});
test('pickCar never shows a different car from the one chosen', () => {
  const a = car(), b = car({ id: '2' });
  assert.equal(pickCar({ connected: true, cars: [a, b] }, '2'), b);
  assert.equal(pickCar({ connected: true, cars: [a] }, '9'), null);
  assert.equal(pickCar({ connected: true, cars: [a] }), a);
  assert.equal(pickCar({ connected: true, cars: [a, b] }), null);
});
