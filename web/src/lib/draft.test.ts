import test from 'node:test';
import assert from 'node:assert/strict';
import { draftReducer, shownLayout, type Draft } from './draft.js';
import { DEFAULT_LAYOUT, type Widget } from './widgets.js';

const tasks: Widget = { id: 'tasks', type: 'tasks', x: 0, y: 0, w: 4, h: 5, config: { masked: true } };
const start = (l: Widget[]) => draftReducer(null, { do: 'start', from: l });

test('a refresh does not disturb the draft', () => { assert.deepEqual(shownLayout(start([]), DEFAULT_LAYOUT), []); });
test('not editing: the saved layout, or the standard one', () => {
  assert.deepEqual(shownLayout(null, [tasks]), [tasks]);
  assert.deepEqual(shownLayout(null, null), DEFAULT_LAYOUT);
});
test('move keeps type and config', () => {
  assert.deepEqual(draftReducer(start([tasks]), { do: 'move', to: [{ i: 'tasks', x: 2, y: 0, w: 4, h: 5 }] }), [{ ...tasks, x: 2 }]);
});
test('removing the last widget leaves an empty wall, not the standard one', () => {
  assert.deepEqual(shownLayout(draftReducer(start([tasks]), { do: 'remove', id: 'tasks' }), null), []);
});
test('add puts the widget on the wall', () => {
  assert.deepEqual(draftReducer(start([tasks]), { do: 'add', type: 'groceries', id: 'groceries' })!.map(w => w.type), ['tasks', 'groceries']);
});
test('config changes one widget', () => {
  assert.deepEqual(draftReducer(start([tasks]), { do: 'config', id: 'tasks', config: { masked: false } })![0].config, { masked: false });
});
test('reset gives the standard layout; stop ends editing', () => {
  assert.deepEqual(draftReducer(start([tasks]), { do: 'reset' }), DEFAULT_LAYOUT);
  assert.equal(draftReducer(start([tasks]), { do: 'stop' }), null);
});
test('a late drag after editing has stopped does nothing', () => {
  const d: Draft = draftReducer(null, { do: 'move', to: [] });
  assert.equal(d, null);
});
