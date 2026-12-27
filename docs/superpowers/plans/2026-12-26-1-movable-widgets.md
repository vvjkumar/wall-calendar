# 1. Movable Widgets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let anyone at the wall add, remove, move and resize every widget, with one layout shared by all walls.

**Architecture:** A layout is a list of `Widget` records stored under the `layout` key of the existing `settings` table. `web/src/lib/widgets.ts` holds the pure rules and is imported by server and web, as `repeat.ts` already is. `Board` draws the layout with react-grid-layout; editing works on a local draft that is saved on Done.

**Tech Stack:** React 18, Express 4, Postgres/PGlite, react-grid-layout 2.2.4, node:test through tsx.

**Spec:** `docs/superpowers/specs/2026-12-26-widgets-and-connectors-design.md`

## Global Constraints

- Node >= 22.9. The only new dependency is `react-grid-layout@2.2.4`, pinned exactly.
- Use vdesign tokens and existing kit classes; no new colours. Touch targets are at least 44px.
- The phone app is unchanged. `npm run typecheck` and `npm run build` pass after every task.
- Grid: 12 columns, 12 rows filling the screen height, 16px gaps. Rows past 12 scroll.
- At 1100px wide and below, widgets stack ordered by y then x, and Edit is hidden.

## Review Focus

- The 30-second state refresh lands mid-edit: the draft must survive (Task 3).
- Every widget is removed: the board stays empty and offers "Add widget", rather than showing the default (Tasks 1, 3).
- A stored layout names a widget type this build lacks: skip it and draw the rest (Task 1).
- Edit is left open on the wall: after two quiet minutes, save the draft and leave edit mode (Task 3).
- Tapping a task or day while editing: it must drag, not tick or open anything (Task 3).

---

### Task 1: Layout rules, storage and test runner

**Files:** Create `web/src/lib/widgets.ts`, `web/src/lib/widgets.test.ts`, `server/testing.ts`, `server/layout.test.ts`. Modify `server/app.ts` (`loadState`, `PUT /api/settings`), `web/src/lib/types.ts`, `package.json`.

**Interfaces — Produces:**
```ts
// web/src/lib/widgets.ts
export type WidgetType = 'weather' | 'calendar' | 'agenda' | 'week' | 'tasks' | 'groceries';
export interface WidgetConfig { masked?: boolean; carId?: string }
export interface Widget { id: string; type: WidgetType; x: number; y: number; w: number; h: number; config?: WidgetConfig }
export const COLS = 12, ROWS = 12;
export const META: Record<WidgetType, { name: string; about: string; icon: string; single: boolean; w: number; h: number; minW: number; minH: number }>;
export const DEFAULT_LAYOUT: Widget[];
export function cleanLayout(v: unknown): Widget[] | null;           // null when v is not an array
export function addWidget(l: Widget[], type: WidgetType, id: string): Widget[]; // at x 0, below everything; no-op if single and present
export function readingOrder(l: Widget[]): Widget[];                // by y, then x
// server/testing.ts: call before importing the app; uses a fresh temporary DATA_DIR
export async function startApp(env?: Record<string, string>): Promise<{ url: string; userCookie: string; displayCookie: string; close(): Promise<void> }>;
```
`Settings` gains `layout: Widget[] | null`; null means "use `DEFAULT_LAYOUT`".

All six types are `single`, with id equal to type. Values:

| type | default x,y,w,h | minW,minH |
|---|---|---|
| weather | 0,0,12,2 | 4,2 |
| calendar | 0,2,4,5 | 3,4 |
| agenda | 0,7,4,5 | 3,3 |
| week | 4,2,4,10 | 3,4 |
| tasks | 8,2,4,6 | 3,3 |
| groceries | 8,8,4,4 | 3,3 |

- [ ] **Step 1: Write failing tests**
```ts
test('cleanLayout keeps [] and rejects non-arrays', () => { assert.deepEqual(cleanLayout([]), []); assert.equal(cleanLayout('x'), null); });
test('cleanLayout skips unknown types and repeated singles', () => {
  const t = DEFAULT_LAYOUT[4];
  assert.deepEqual(cleanLayout([{ ...t, type: 'nope' }, t, { ...t, id: 'again' }]), [t]);
});
test('cleanLayout clamps to the grid and minimum size', () => {
  const [w] = cleanLayout([{ id: 'tasks', type: 'tasks', x: 40, y: -2, w: 1, h: 1 }])!;
  assert.deepEqual([w.x, w.y, w.w, w.h], [9, 0, 3, 3]);
});
test('cleanLayout keeps only known config', () =>
  assert.deepEqual(cleanLayout([{ ...DEFAULT_LAYOUT[0], config: { masked: true, evil: 1 } }])![0].config, { masked: true }));
test('addWidget goes below everything, once', () => {
  const l = addWidget(DEFAULT_LAYOUT.filter(w => w.type !== 'groceries'), 'groceries', 'groceries');
  assert.equal(l.at(-1)!.y, 12); assert.equal(addWidget(l, 'groceries', 'g2').length, l.length);
});
// server/layout.test.ts, using displayCookie
test('layout: null at first, saved, emptied, then reset', async () => { /* GET state -> null; PUT {layout:[tasks]} -> same back; PUT {layout:[]} -> []; PUT {layout:null} -> null */ });
test('a bad layout is refused', async () => { /* PUT {layout:'x'} -> 400 and the stored layout is unchanged */ });
```
- [ ] **Step 2:** Add script `"test": "node --import tsx --test \"server/**/*.test.ts\" \"web/src/**/*.test.ts\""`. Run `npm test`; expect FAIL, module not found.
- [ ] **Step 3:** Implement `widgets.ts` and `testing.ts`. `testing.ts` sets `DATA_DIR`, `ALLOWED_EMAILS=test@example.com` and clears `DATABASE_URL`/`DEMO`, signs cookies with `sign()`, and inserts a `devices` row for the display. Cap layouts at 40 widgets and ids at 60 characters.
- [ ] **Step 4:** Wire `layout` into `loadState` (through `cleanLayout`) and `PUT /api/settings` (null resets; a non-array returns 400).
- [ ] **Step 5:** Run `npm test && npm run typecheck`; expect PASS. Commit: `Wall layout: rules, storage and a test runner`.

### Task 2: Draw the wall from the layout

**Files:** Create `web/src/widgets/registry.tsx`, `web/src/widgets/context.tsx`, `web/src/components/Board.tsx`. Modify `web/src/Wall.tsx`, `web/src/components/Lists.tsx`, `web/src/styles/app.css`, `package.json`.

**Interfaces — Consumes:** Task 1. **Produces:**
```ts
// context.tsx: what widgets share. Calendar and agenda stay linked through it.
export interface WallCtx { now: Date; today: Date; selected: Date; view: { y: number; m: number }; jump: Jump; counts: Map<string, number>; wx: Wx | null; calKey: string; pick(d: Date): void; follow(d: Date): void; navMonth(n: number): void }
export const WallContext: React.Context<WallCtx | null>; export const useWall: () => WallCtx;
// registry.tsx
export const RENDER: Record<WidgetType, (p: { widget: Widget }) => JSX.Element>;
// Board.tsx
export function Board(p: { layout: Widget[]; editing: boolean; onChange(l: Widget[]): void; onRemove(id: string): void }): JSX.Element;
```

- [ ] **Step 1:** Install `react-grid-layout@2.2.4` with `--save-exact`; import its `css/styles.css` in `Board.tsx`.
- [ ] **Step 2:** Split `Lists` into exported `TasksWidget` and `GroceriesWidget`, each a `card wl-card` with its own title, count, expand button and `EditItem`. Remove `Lists` and the tab pill.
- [ ] **Step 3:** Move the shared state in `Wall.tsx` into `WallContext`; build `RENDER` from the existing components with their props unchanged.
- [ ] **Step 4:** Build `Board`: `useContainerWidth` for width and a `ResizeObserver` for height; `rowHeight = max(40, (height - 16 * 11) / 12)`, margin `[16, 16]`, container padding `[0, 0]`, vertical compaction. Drag and resize are enabled only when `editing`. Below 1101px, render a plain stack in `readingOrder`.
- [ ] **Step 5:** CSS: each cell fills its box; replace the `.wl-cols3` and `.wl-stack` wall rules; let the calendar's six rows share the height available.
- [ ] **Step 6:** Run `npm test && npm run build`. Then run `npm run demo` and screenshot 1920x1080, 1280x720 and 1024x768. Expect the current arrangement with tasks above groceries, nothing clipped, and a calendar tap still moving the list. Commit: `Wall: draw widgets from the saved layout`.

### Task 3: Edit mode, gallery and reset

**Files:** Create `web/src/components/WidgetGallery.tsx`, `web/src/lib/draft.ts`, `web/src/lib/draft.test.ts`. Modify `web/src/Wall.tsx`, `web/src/components/Board.tsx`, `web/src/data.tsx`, `web/src/styles/app.css`, `README.md`.

**Interfaces — Consumes:** Tasks 1 and 2. **Produces:**
```ts
// draft.ts
export type Draft = Widget[] | null; // null = not editing
export type DraftAction = { do: 'start'; from: Widget[] } | { do: 'move'; to: { i: string; x: number; y: number; w: number; h: number }[] } | { do: 'add'; type: WidgetType; id: string } | { do: 'remove'; id: string } | { do: 'config'; id: string; config: WidgetConfig } | { do: 'reset' } | { do: 'stop' };
export function draftReducer(d: Draft, a: DraftAction): Draft;
export const shownLayout: (draft: Draft, saved: Widget[] | null) => Widget[]; // draft ?? saved ?? DEFAULT_LAYOUT
// data.tsx
saveLayout(l: Widget[] | null): Promise<boolean>; // updates at once; on failure shows a toast and returns false
// WidgetGallery.tsx
export function WidgetGallery(p: { open: boolean; layout: Widget[]; onAdd(t: WidgetType): void; onClose(): void }): JSX.Element;
```

- [ ] **Step 1: Write failing tests**
```ts
test('a refresh does not disturb the draft', () => { const d = draftReducer(null, { do: 'start', from: [] }); assert.deepEqual(shownLayout(d, DEFAULT_LAYOUT), []); });
test('move keeps type and config', () => { /* start with a masked widget, move it to x 2: only x changes */ });
test('remove the last widget leaves [], not the default', () => { /* shownLayout(result, null) is [] */ });
test('reset gives DEFAULT_LAYOUT; stop gives null', () => { /* both */ });
```
- [ ] **Step 2:** Run `npm test`; expect FAIL. Implement `draft.ts`; expect PASS.
- [ ] **Step 3:** Top bar: an **Edit** button beside Quick add. While editing, show **Add widget**, **Reset**, **Cancel** and **Done** instead. Done saves; if saving fails, stay in edit mode with the draft intact. Two quiet minutes does the same as Done.
- [ ] **Step 4:** While editing, each cell has a transparent cover that takes all pointer input, a 44px × button labelled "Remove {name}", and a 44px corner grip. The gallery uses `Dialog`; a `single` widget already on the wall reads "On the wall" and is disabled. An empty board shows "Nothing on the wall yet." with Add widget.
- [ ] **Step 5:** Verify in the demo with Playwright touch emulation: move tasks, resize the calendar, remove groceries, press Done, reload, and expect the arrangement to persist. Edit for over 30 seconds and expect no snap-back. Tap a task while editing and expect it not to tick. Reset restores the default.
- [ ] **Step 6:** Add a README line on arranging the wall. Run `npm test && npm run build`. Commit: `Arrange the wall: move, resize, add and remove widgets`.
