import test from 'node:test';
import assert from 'node:assert/strict';
import { addWidget, cleanLayout, DEFAULT_LAYOUT, META, readingOrder, rowsShown, type Widget } from './widgets.js';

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
  assert.equal(l.at(-1)!.y, 10);
  assert.equal(addWidget(l, 'groceries', 'g2').length, l.length);
  assert.equal(addWidget([], 'tasks', 'tasks')[0].y, 0);
});
test('readingOrder goes top to bottom, then left to right', () => {
  assert.deepEqual(readingOrder([...DEFAULT_LAYOUT].reverse()).map(w => w.type), ['calendar', 'week', 'tasks', 'agenda', 'groceries']);
});
test('money widgets can repeat, and hide their amounts when added', () => {
  const l = addWidget(addWidget([], 'cards', 'c1'), 'cards', 'c2');
  assert.equal(l.length, 2);
  assert.deepEqual(l.map(w => w.config), [{ masked: true }, { masked: true }]);
  assert.deepEqual(cleanLayout(l), l);
});

const weather = { id: 'weather', type: 'weather', x: 0, y: 0, w: 12, h: 2 };
const place = (id: string, x: number, y: number, w: number, h: number): Widget => ({ id, type: 'cards', x, y, w, h });
const spots = (l: Widget[] | null) => l!.map(w => [w.id, w.x, w.y]);

test('a wall saved with the old weather banner keeps its arrangement, moved up into the gap', () => {
  assert.deepEqual(cleanLayout([weather, ...DEFAULT_LAYOUT.map(w => ({ ...w, y: w.y + 2 }))]), DEFAULT_LAYOUT);
});
test('an old banner that was narrow or lower down closes only its own gap', () => {
  const old = [place('a', 0, 0, 6, 3), { ...weather, y: 3, w: 6 }, place('b', 0, 5, 6, 2), place('c', 6, 0, 6, 4), place('d', 6, 4, 6, 3)];
  assert.deepEqual(spots(cleanLayout(old)), [['a', 0, 0], ['b', 0, 3], ['c', 6, 0], ['d', 6, 4]]);
});
test('ten rows fill the screen, up to twelve are squeezed in, and more than that scrolls', () => {
  const tall = (h: number) => [place('a', 0, 0, 4, h)];
  assert.deepEqual([rowsShown([], false), rowsShown(DEFAULT_LAYOUT, false), rowsShown(tall(12), false), rowsShown(tall(16), false)], [10, 10, 12, 12]);
  assert.equal(rowsShown(tall(16), true), 16, 'arranging shows everything');
});
