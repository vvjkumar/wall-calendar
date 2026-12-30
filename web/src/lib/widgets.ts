// The wall's layout: which widgets are on it, where, and how big. Shared by the server (which checks it) and the wall (which draws it).
export type WidgetType = 'calendar' | 'agenda' | 'week' | 'tasks' | 'groceries' | 'cards' | 'spent' | 'accounts' | 'car' | 'powerwall';
/** `masked`: amounts show as dots until tapped. `carId`: which car a car widget is about. */
export interface WidgetConfig { masked?: boolean; carId?: string }
export interface Widget { id: string; type: WidgetType; x: number; y: number; w: number; h: number; config?: WidgetConfig }
/** `single`: only one can be on the wall. `w` and `h` are the size it is added at. `money`: its amounts can be hidden until tapped. */
export interface WidgetMeta { name: string; about: string; icon: string; single: boolean; w: number; h: number; minW: number; minH: number; money?: true }

export const COLS = 12;
const ROWS = 10, MAX_ROWS = 12;
/** How many rows fill the screen. A slightly taller wall is squeezed to fit; past that it scrolls, except while arranging. */
export const rowsShown = (l: Widget[], editing: boolean) => {
  const all = Math.max(ROWS, ...l.map(w => w.y + w.h));
  return editing ? all : Math.min(MAX_ROWS, all);
};
const MAX_WIDGETS = 40, MAX_Y = 400, MAX_H = 24;

export const META: Record<WidgetType, WidgetMeta> = {
  calendar: { name: 'Calendar', about: 'The month; tap a day to jump to it', icon: 'ri-calendar-line', single: true, w: 4, h: 5, minW: 3, minH: 4 },
  agenda: { name: 'Coming up', about: 'Every event, one day after another', icon: 'ri-calendar-event-line', single: true, w: 4, h: 5, minW: 3, minH: 3 },
  week: { name: 'This week’s weather', about: 'High, low and rain for seven days', icon: 'ri-sun-line', single: true, w: 4, h: 10, minW: 3, minH: 4 },
  tasks: { name: 'Tasks', about: 'Today, this week and backlog', icon: 'ri-checkbox-circle-line', single: true, w: 4, h: 5, minW: 3, minH: 3 },
  groceries: { name: 'Groceries', about: 'The shopping list', icon: 'ri-shopping-basket-2-line', single: true, w: 4, h: 5, minW: 3, minH: 3 },
  cards: { name: 'Card balance', about: 'What your credit cards add up to', icon: 'ri-bank-card-line', single: false, w: 3, h: 2, minW: 2, minH: 2, money: true },
  spent: { name: 'Spent this month', about: 'Across the accounts you count', icon: 'ri-shopping-bag-3-line', single: false, w: 3, h: 2, minW: 2, minH: 2, money: true },
  accounts: { name: 'Account balances', about: 'Each card and account', icon: 'ri-wallet-3-line', single: false, w: 4, h: 4, minW: 3, minH: 3, money: true },
  car: { name: 'Car battery', about: 'Your Tesla’s charge and range', icon: 'ri-car-line', single: false, w: 3, h: 3, minW: 2, minH: 2 },
  powerwall: { name: 'Home battery', about: 'Powerwall, solar and grid', icon: 'ri-battery-2-charge-line', single: true, w: 3, h: 3, minW: 2, minH: 2 },
};
export const TYPES = Object.keys(META) as WidgetType[];

const at = (type: WidgetType, x: number, y: number): Widget => ({ id: type, type, x, y, w: META[type].w, h: META[type].h });
export const DEFAULT_LAYOUT: Widget[] = [at('calendar', 0, 0), at('agenda', 0, 5), at('week', 4, 0), at('tasks', 8, 0), at('groceries', 8, 5)];

const whole = (v: unknown, fallback: number, min: number, max: number) =>
  Math.min(max, Math.max(min, typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback));

function cleanConfig(v: any): WidgetConfig | undefined {
  const c: WidgetConfig = {};
  if (typeof v?.masked === 'boolean') c.masked = v.masked;
  if (typeof v?.carId === 'string' && v.carId) c.carId = v.carId.slice(0, 60);
  return Object.keys(c).length ? c : undefined;
}

/** Moves every widget up as far as it will go, as the grid does when it draws them. */
function floatUp(l: Widget[]): Widget[] {
  const set: Widget[] = [];
  for (const w of readingOrder(l)) set.push({ ...w, y: Math.max(0, ...set.filter(s => s.x < w.x + w.w && w.x < s.x + s.w).map(s => s.y + s.h)) });
  return l.map(w => set.find(s => s.id === w.id)!);
}

/** A layout made safe to store and draw. Types this version does not know are left out. Null when it is not a list at all. */
export function cleanLayout(v: unknown): Widget[] | null {
  if (!Array.isArray(v)) return null;
  const out: Widget[] = [], ids = new Set<string>();
  for (const r of v) {
    if (out.length >= MAX_WIDGETS) break;
    if (!r || typeof r.id !== 'string' || !r.id || r.id.length > 60 || ids.has(r.id) || !TYPES.includes(r.type)) continue;
    const type = r.type as WidgetType, m = META[type];
    if (m.single && out.some(w => w.type === type)) continue;
    const w = whole(r.w, m.w, m.minW, COLS), h = whole(r.h, m.h, m.minH, MAX_H), config = cleanConfig(r.config);
    ids.add(r.id);
    out.push({ id: r.id, type, x: whole(r.x, 0, 0, COLS - w), y: whole(r.y, 0, 0, MAX_Y), w, h, ...(config ? { config } : {}) });
  }
  // The weather used to be a widget; it is in the top bar now. Close the gap it leaves.
  return v.some(r => r?.type === 'weather') ? floatUp(out) : out;
}

/** Puts a widget below everything else. Does nothing if only one is allowed and it is already there. */
export function addWidget(l: Widget[], type: WidgetType, id: string): Widget[] {
  if (META[type].single && l.some(w => w.type === type)) return l;
  return [...l, { ...at(type, 0, Math.max(0, ...l.map(w => w.y + w.h))), id, ...(META[type].money ? { config: { masked: true } } : {}) }];
}

/** Top to bottom, then left to right: the order widgets stack in on a small screen. */
export const readingOrder = (l: Widget[]): Widget[] => [...l].sort((a, b) => a.y - b.y || a.x - b.x);
