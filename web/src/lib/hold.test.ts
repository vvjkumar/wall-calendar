import test from 'node:test';
import assert from 'node:assert/strict';
import { holdCompactor } from './hold.js';

const week = { i: 'week', x: 4, y: 2, w: 4, h: 10 }, weather = { i: 'weather', x: 0, y: 0, w: 12, h: 2 }, tasks = { i: 'tasks', x: 0, y: 2, w: 4, h: 5 };
const pos = (l: readonly { i: string; x: number; y: number; w: number; h: number }[], i: string) => { const p = l.find(x => x.i === i)!; return [p.x, p.y, p.w, p.h]; };

test('a widget pulled wider stays put and pushes its tall neighbour down', () => {
  const out = holdCompactor({ current: 'calendar' }).compact([weather, tasks, week, { i: 'calendar', x: 0, y: 7, w: 5, h: 6 }], 12);
  assert.deepEqual(pos(out, 'calendar'), [0, 7, 5, 6]);
  assert.deepEqual(pos(out, 'week'), [4, 13, 4, 10]);
  assert.deepEqual(pos(out, 'tasks'), [0, 2, 4, 5]);
});
test('the held widget can still be moved and resized afterwards', () => {
  const out = holdCompactor({ current: 'week' }).compact([weather, week], 12);
  assert.ok(!out.find(x => x.i === 'week')!.static);
});
test('with nothing held, widgets float up as usual', () => {
  assert.deepEqual(pos(holdCompactor({ current: null }).compact([{ ...week, y: 9 }], 12), 'week'), [4, 0, 4, 10]);
});
