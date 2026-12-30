import test from 'node:test';
import assert from 'node:assert/strict';
import { describeRepeat, endOfWeek, fallsOn, nextAfter, repeatFrom, toRRule } from './repeat.js';
import type { Repeat } from './types.js';

const yearly = (from: string): Repeat => repeatFrom({ freq: 'yearly', days: [] }, from);

test('yearly falls on the same date every year', () => {
  const r = yearly('2026-12-30');
  assert.deepEqual(r, { freq: 'yearly', days: [30], from: '2026-12-30' });
  assert.equal(nextAfter(r, '2026-12-29'), '2026-12-30');
  assert.equal(nextAfter(r, '2026-12-30'), '2027-12-30');
  assert.equal(describeRepeat(r), 'Every year on December 30');
  assert.equal(toRRule(r), 'RRULE:FREQ=YEARLY');
});
test('29 February falls on the 28th in ordinary years', () => {
  const r = yearly('2028-02-29');
  assert.equal(nextAfter(r, '2028-02-29'), '2029-02-28');
  assert.equal(nextAfter(r, '2031-03-01'), '2032-02-29');
  assert.equal(toRRule(r), 'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1');
});
test('fallsOn and endOfWeek', () => {
  assert.equal(fallsOn({ freq: 'weekly', days: [3] }, '2026-12-30'), true); // a Wednesday
  assert.equal(fallsOn({ freq: 'weekly', days: [3] }, '2026-12-29'), false);
  assert.equal(endOfWeek('2026-12-27'), '2027-01-02'); // Sunday to Saturday
  assert.equal(endOfWeek('2027-01-02'), '2027-01-02');
});
