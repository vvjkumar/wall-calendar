import test from 'node:test';
import assert from 'node:assert/strict';
import { batteryStatus, gridText, kw } from './energy.js';
import type { HomeEnergy } from './types.js';

const now = new Date('2026-12-30T12:00:00Z');
const home = (more: Partial<HomeEnergy> = {}): HomeEnergy => ({ battery: 80, batteryW: 0, solarW: 0, homeW: 0, gridW: 0, receivedAt: now.toISOString(), ...more });

test('what the battery is doing: a positive figure is power leaving it', () => {
  assert.equal(batteryStatus(home({ batteryW: -1500 }), now), 'Charging');
  assert.equal(batteryStatus(home({ batteryW: 900 }), now), 'Powering the home');
  assert.equal(batteryStatus(home({ batteryW: 40 }), now), 'Standing by');
  assert.equal(batteryStatus(home({ batteryW: null }), now), '');
  assert.equal(batteryStatus(home({ batteryW: 900, receivedAt: new Date(+now - 16 * 60e3).toISOString() }), now), 'Offline');
});
test('grid and power', () => {
  assert.equal(gridText(1200), '1.2 kW in');
  assert.equal(gridText(-800), '0.8 kW out');
  assert.equal(gridText(20), '0 kW');
  assert.equal(gridText(null), '–');
  assert.equal(kw(4201), '4.2 kW');
  assert.equal(kw(-12), '0 kW'); // solar draws a trickle at night
  assert.equal(kw(null), '–');
});
