import test from 'node:test';
import assert from 'node:assert/strict';
import { addWidget, cleanLayout, DEFAULT_LAYOUT, META, readingOrder } from './widgets.js';

const tasks = DEFAULT_LAYOUT.find(w => w.type === 'tasks')!;

test('cleanLayout keeps an empty wall and rejects anything that is not a list', () => {
  assert.deepEqual(cleanLayout([]), []);
  assert.equal(cleanLayout('x'), null);
  assert.equal(cleanLayout(null), null);
});
test('cleanLayout skips unknown types, junk and repeated singles', () => {
  assert.deepEqual(cleanLayout([{ ...tasks, type: 'nope' }, { ...tasks, type: 'toString' }, null, 7, tasks, { ...tasks, id: 'again' }]), [tasks]);
});
test('cleanLayout clamps to the grid and the minimum size', () => {
  const [w] = cleanLayout([{ id: 'tasks', type: 'tasks', x: 40, y: -2, w: 1, h: 1 }])!;
  assert.deepEqual([w.x, w.y, w.w, w.h], [9, 0, 3, 3]);
  const [n] = cleanLayout([{ id: 'tasks', type: 'tasks', x: 'a', w: 99, h: null }])!;
  assert.deepEqual([n.x, n.y, n.w, n.h], [0, 0, 12, META.tasks.h]);
});
test('cleanLayout keeps only known config', () => {
  assert.deepEqual(cleanLayout([{ ...DEFAULT_LAYOUT[0], config: { masked: true, evil: 1 } }])![0].config, { masked: true });
});
test('the default layout is already clean', () => { assert.deepEqual(cleanLayout(DEFAULT_LAYOUT), DEFAULT_LAYOUT); });
test('addWidget goes below everything, once', () => {
  const l = addWidget(DEFAULT_LAYOUT.filter(w => w.type !== 'groceries'), 'groceries', 'groceries');
  assert.equal(l.at(-1)!.y, 12);
  assert.equal(addWidget(l, 'groceries', 'g2').length, l.length);
  assert.equal(addWidget([], 'tasks', 'tasks')[0].y, 0);
});
test('readingOrder goes top to bottom, then left to right', () => {
  assert.deepEqual(readingOrder([...DEFAULT_LAYOUT].reverse()).map(w => w.type), ['weather', 'calendar', 'week', 'tasks', 'agenda', 'groceries']);
});
test('money widgets can repeat, and hide their amounts when added', () => {
  const l = addWidget(addWidget([], 'cards', 'c1'), 'cards', 'c2');
  assert.equal(l.length, 2);
  assert.deepEqual(l.map(w => w.config), [{ masked: true }, { masked: true }]);
  assert.deepEqual(cleanLayout(l), l);
});
