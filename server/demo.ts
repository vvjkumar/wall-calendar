// Demo mode (DEMO=1): a made-up family and a repeating week, so every week on the wall has something on it.
import { query, ready } from './db.js';
import { uid } from './secure.js';
import type { Cars, Energy, Money } from '../web/src/lib/types.js';

export type Who = 0 | 1 | 2 | null; // index into the demo family; null is everyone

// [weekday 0=Sunday, time, title, who]
const WEEKLY: [number, string, string, Who][] = [
  [0, '11:00', 'Brunch with grandparents', null], [0, '17:30', 'Meal prep', 1],
  [1, '08:15', 'School drop-off', 1], [1, '11:30', 'Product review', 0], [1, '13:00', 'Lunch with Priya', 1], [1, '15:30', 'Dentist', 2], [1, '17:30', 'Soccer practice', 2], [1, '19:00', 'Pasta night', null],
  [2, '09:00', 'Offsite planning', 0], [2, '18:00', 'Dinner with the Okafors', null],
  [3, '16:00', 'Piano lesson', 2], [3, '18:30', 'Parent-teacher call', 1],
  [4, '07:30', 'Bins and recycling out', null], [4, '18:30', 'Winter concert', 2],
  [5, '10:00', 'Car service', 0], [5, '19:00', 'Movie night', null],
  [6, '09:00', 'Farmers market', null], [6, '14:00', 'Birthday party', 2],
];

export function demoEvents(from: string, to: string, people: string[]) {
  const out: any[] = [];
  const start = new Date(from), end = new Date(to);
  for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1); d < end; d.setDate(d.getDate() + 1)) {
    for (const [dow, time, title, who] of WEEKLY) {
      if (d.getDay() !== dow) continue;
      const [h, m] = time.split(':').map(Number);
      const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
      out.push({ id: `demo:${s.toISOString()}:${title}`, calendarId: 'demo', personId: who === null ? null : people[who] ?? null, title, start: s.toISOString(), end: new Date(+s + 3600e3).toISOString(), allDay: false });
    }
  }
  return out;
}

export async function seedDemo() {
  await ready;
  if ((await query('select 1 from people limit 1')).length) return;
  const ids = [uid(), uid(), uid()];
  const family = [['Vishal', 'adult'], ['Maya', 'adult'], ['Arjun', 'child']];
  for (let i = 0; i < family.length; i++) await query('insert into people (id, name, role, tone, sort) values ($1, $2, $3, $4, $5)', [ids[i], family[i][0], family[i][1], i, i]);
  await query("insert into settings (key, value) values ('place', $1::jsonb), ('units', '\"f\"') on conflict do nothing", [JSON.stringify({ name: 'San Francisco, California', lat: 37.7749, lon: -122.4194 })]);
  const t = async (title: string, tag: string, who: number[], done = false) => {
    const id = uid();
    await query('insert into tasks (id, title, tag, done, done_at) values ($1, $2, $3, $4, $5)', [id, title, tag, done, done ? new Date() : null]);
    for (const w of who) await query('insert into task_people (task_id, person_id) values ($1, $2)', [id, ids[w]]);
  };
  await t('Call the pediatrician about flu shots', 'today', [1]); await t('Send offsite expenses', 'today', [0]);
  await t('Practise piano for 20 minutes', 'today', [2]); await t('Water the plants', 'today', [0, 1], true);
  await t('Replace the hallway bulb', 'week', [0]); await t('Book holiday flights', 'week', [0, 1]); await t('Science project poster', 'week', [2]); await t('Wrap the birthday present', 'week', [1]);
  await t('Sort the garage shelves', 'backlog', [0, 1, 2]); await t('Renew car registration', 'backlog', [0]); await t('Fix the back gate latch', 'backlog', [0]); await t('Order a new bike helmet', 'backlog', [2]);
  await t('Take the bins out', 'today', [2], true);
  for (const [name, done] of [['Oat milk', false], ['Eggs', true], ['Sourdough loaf', false], ['Bananas', false], ['Baby spinach', false], ['Greek yogurt', false], ['Chicken thighs', false], ['Olive oil', false]] as const) {
    await query('insert into groceries (id, name, done, done_at) values ($1, $2, $3, $4)', [uid(), name, done, done ? new Date() : null]);
  }
}

export function demoMoney(today: string): Money {
  const at = new Date(Date.now() - 40 * 60e3).toISOString(), usd = (value: number) => ({ currency: 'USD', value });
  const account = (id: string, bankId: string, name: string, mask: string, type: string, value: number) => ({ id, bankId, name, mask, type, balance: usd(value), counted: true, duplicate: false });
  return {
    configured: true, month: today.slice(0, 7), cards: [usd(2351.68)], spent: [usd(3184.2)], spentReady: true, asOf: at,
    banks: [{ id: 'demo-1', name: 'Harbor Bank', status: 'ok', syncedAt: at }, { id: 'demo-2', name: 'Summit Card', status: 'ok', syncedAt: at }],
    accounts: [account('d1', 'demo-2', 'Travel card', '4417', 'credit', 1846.23), account('d2', 'demo-1', 'Everyday card', '0932', 'credit', 505.45), account('d3', 'demo-1', 'Joint checking', '7710', 'depository', 6420.11)],
  };
}

export const demoCars = (): Cars => ({ connected: true, cars: [{ id: '1', name: 'Blue Thunder', battery: 72, rangeKm: 380, charging: 'Charging', state: 'charging', pluggedIn: true, reportedAt: new Date(Date.now() - 2 * 60e3).toISOString(), receivedAt: new Date().toISOString() }] });

export const demoEnergy = (): Energy => ({ connected: true, home: { battery: 84, batteryW: -2100, solarW: 4300, homeW: 1400, gridW: -800, receivedAt: new Date().toISOString() } });
