import test from 'node:test';
import assert from 'node:assert/strict';
import { describeRepeat, endOfWeek, fallsOn, fromRRule, nextAfter, repeatFrom, toRRule } from './repeat.js';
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
test('a rule written for Google is read back', () => {
  for (const freq of ['daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly'] as const)
    for (const date of ['2026-12-30', '2027-01-31', '2028-02-29']) {
      const r = repeatFrom({ freq, days: [] }, date);
      assert.deepEqual(fromRRule([toRRule(r)], date), r, `${freq} ${date}`);
    }
});
test('Google’s own short forms are read, and anything richer is called other', () => {
  assert.deepEqual(fromRRule(['RRULE:FREQ=WEEKLY'], '2026-12-30'), { freq: 'weekly', days: [3] });
  assert.deepEqual(fromRRule(['EXDATE:20270106', 'RRULE:FREQ=MONTHLY;COUNT=4'], '2026-12-30'), { freq: 'monthly', days: [30] });
  for (const odd of ['RRULE:FREQ=MONTHLY;BYDAY=2TU', 'RRULE:FREQ=DAILY;INTERVAL=3', 'RRULE:FREQ=WEEKLY;INTERVAL=4', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=1,15', 'RRULE:FREQ=HOURLY', 'RRULE:FREQ=YEARLY;BYMONTH=3'])
    assert.equal(fromRRule([odd], '2026-12-30'), 'other', odd);
});
