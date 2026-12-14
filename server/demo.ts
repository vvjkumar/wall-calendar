// Demo mode (DEMO=1): a repeating family week, so every week on the wall has something on it.
import { store, save, uid } from './store.js';
import type { CalEvent } from './google.js';

// [weekday 0=Sunday, time, title]
const WEEKLY: [number, string, string][] = [
  [0, '11:00', 'Brunch with grandparents'], [0, '17:30', 'Meal prep'],
  [1, '08:15', 'School drop-off'], [1, '11:30', 'Product review'], [1, '13:00', 'Lunch with Priya'], [1, '15:30', 'Dentist'], [1, '17:30', 'Soccer practice'], [1, '19:00', 'Pasta night'],
  [2, '09:00', 'Offsite planning'], [2, '18:00', 'Dinner with the Okafors'],
  [3, '16:00', 'Piano lesson'], [3, '18:30', 'Parent-teacher call'],
  [4, '07:30', 'Bins and recycling out'], [4, '18:30', 'Winter concert'],
  [5, '10:00', 'Car service'], [5, '19:00', 'Movie night'],
  [6, '09:00', 'Farmers market'], [6, '14:00', 'Birthday party'],
];

export function demoEvents(from: string, to: string): CalEvent[] {
  const out: CalEvent[] = [];
  const start = new Date(from), end = new Date(to);
  for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1); d < end; d.setDate(d.getDate() + 1)) {
    for (const [dow, time, title] of WEEKLY) {
      if (d.getDay() !== dow) continue;
      const [h, m] = time.split(':').map(Number);
      const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
      out.push({ id: `demo:${s.toISOString()}:${title}`, calendarId: 'demo', title, start: s.toISOString(), end: new Date(+s + 3600e3).toISOString(), allDay: false });
    }
  }
  return out;
}

export function seedDemo() {
  if (store.seeded) return;
  const t = (title: string, tag: 'today' | 'week' | 'backlog', done = false) => ({ id: uid(), title, tag, done, created: Date.now() });
  store.tasks.push(
    t('Call the pediatrician about flu shots', 'today'), t('Send offsite expenses', 'today'), t('Practise piano for 20 minutes', 'today'), t('Water the plants', 'today', true),
    t('Replace the hallway bulb', 'week'), t('Book holiday flights', 'week'), t('Science project poster', 'week'), t('Wrap the birthday present', 'week'),
    t('Sort the garage shelves', 'backlog'), t('Renew car registration', 'backlog'), t('Fix the back gate latch', 'backlog'), t('Order a new bike helmet', 'backlog'),
  );
  for (const [name, done] of [['Oat milk', false], ['Eggs', true], ['Sourdough loaf', false], ['Bananas', false], ['Baby spinach', false], ['Greek yogurt', false], ['Chicken thighs', false], ['Olive oil', false]] as const) {
    store.groceries.push({ id: uid(), name, done, created: Date.now() });
  }
  if (!store.settings.place) store.settings.place = { name: 'San Francisco, California', lat: 37.7749, lon: -122.4194 };
  store.seeded = true;
  save();
}
