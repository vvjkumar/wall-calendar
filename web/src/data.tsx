import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { api } from './lib/api';
import { useAppState } from './hooks';
import { dateKey } from './lib/dates';
import type { AppState, Item, Me, Person, Repeat, Settings, Tag } from './lib/types';
import type { Widget } from './lib/widgets';
import { Toasts, type ToastMsg } from './components/Dialog';

export interface ItemPatch { done?: boolean; tag?: Tag; title?: string; assignees?: string[]; pos?: number; repeat?: Repeat | null }
export interface NewEvent { title: string; date: string; endDate: string; allDay: boolean; start?: string; end?: string; calendarId: string; repeat?: Repeat }
export interface EventChange { calendarId: string; series?: string; title?: string; location?: string; when?: { date: string; endDate: string; allDay: boolean; start?: string; end?: string }; repeat?: Repeat | null; instance?: string }
export interface PersonInput { name: string; role: 'adult' | 'child'; avatar?: string | null; email?: string }

interface Data {
  state: AppState; me: Me; offline: boolean; people: Person[]; person: (id: string) => Person | undefined;
  eventsRev: number; addEvent: (e: NewEvent) => Promise<boolean>;
  updateEvent: (id: string, e: EventChange) => Promise<boolean>; deleteEvent: (id: string, calendarId: string, title: string) => Promise<boolean>;
  reload: () => Promise<void>; toast: (title: string, desc?: string, icon?: string) => void;
  addTask: (title: string, tag: Tag, assignees: string[], repeat?: Repeat | null) => Promise<void>;
  updateTask: (id: string, p: ItemPatch) => void; deleteTask: (id: string) => void;
  addGrocery: (name: string, assignees?: string[]) => Promise<void>;
  updateGrocery: (id: string, p: ItemPatch) => void; deleteGrocery: (id: string) => void; clearGroceries: () => void;
  saveSettings: (p: Partial<Settings>) => void;
  /** null puts the standard layout back. False when it could not be saved. */
  saveLayout: (l: Widget[] | null) => Promise<boolean>;
  addPerson: (p: PersonInput) => Promise<void>; updatePerson: (id: string, p: Partial<PersonInput>) => Promise<void>; deletePerson: (id: string) => Promise<void>;
  setCalendar: (id: string, p: { enabled?: boolean; personId?: string | null }) => void;
}

const Ctx = createContext<Data | null>(null);
export const useData = () => useContext(Ctx)!;

export function DataProvider({ me, children }: { me: Me; children: ReactNode }) {
  const { state, setState, reload, offline } = useAppState();
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [eventsRev, setEventsRev] = useState(0); // bumped after an event is added, so every calendar view re-reads Google
  const toast = useCallback((title: string, desc?: string, icon?: string) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, title, desc, icon }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3500);
  }, []);

  const value = useMemo<Data | null>(() => {
    if (!state) return null;
    const patch = (fn: (s: AppState) => AppState) => setState(s => (s ? fn(s) : s));
    const fail = (what: string) => () => { toast(`Could not ${what}`, 'Check the connection.', 'ri-error-warning-line'); reload(); };
    const apply = (it: Item, p: ItemPatch): Item => ({ ...it, ...p, doneAt: p.done === undefined ? it.doneAt : p.done ? new Date().toISOString() : null } as Item);

    const add = async (path: 'tasks' | 'groceries', body: object, what: string, title: string, icon: string) => {
      try { await api.post(`/api/${path}`, body); await reload(); toast(what, title, icon); } catch { fail('save that')(); }
    };
    const upd = (path: 'tasks' | 'groceries', key: 'tasks' | 'groceries', id: string, p: ItemPatch) => {
      patch(s => ({ ...s, [key]: s[key].map(i => (i.id === id ? apply(i, p) : i)) }));
      api.patch(`/api/${path}/${id}`, p.repeat !== undefined ? { ...p, today: dateKey(new Date()) } : p).catch(fail('save that change')).then(() => { if (p.repeat !== undefined) reload(); });
    };
    const del = (path: 'tasks' | 'groceries', key: 'tasks' | 'groceries', id: string) => {
      patch(s => ({ ...s, [key]: s[key].filter(i => i.id !== id) }));
      api.del(`/api/${path}/${id}?today=${dateKey(new Date())}`).catch(fail('delete that'));
    };
    return {
      eventsRev, state, me, offline, people: state.people,
      addEvent: async e => {
        try {
          await api.post('/api/events', { ...e, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
          setEventsRev(n => n + 1); toast(e.repeat ? 'Repeating event added to Google Calendar' : 'Added to Google Calendar', e.title, e.repeat ? 'ri-repeat-line' : 'ri-calendar-event-line'); return true;
        } catch (err) { toast('Could not add the event', (err as Error).message, 'ri-error-warning-line'); return false; }
      },
      updateEvent: async (id, e) => {
        try {
          await api.patch(`/api/events/${encodeURIComponent(id)}`, { ...e, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...(e.when ? { when: { ...e.when, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone } } : {}) });
          setEventsRev(n => n + 1); toast('Saved to Google Calendar', e.title, 'ri-calendar-event-line'); return true;
        } catch (err) { toast('Could not save the event', (err as Error).message, 'ri-error-warning-line'); return false; }
      },
      deleteEvent: async (id, calendarId, title) => {
        try {
          await api.del(`/api/events/${encodeURIComponent(id)}?calendarId=${encodeURIComponent(calendarId)}`);
          setEventsRev(n => n + 1); toast('Deleted from Google Calendar', title, 'ri-delete-bin-line'); return true;
        } catch (err) { toast('Could not delete the event', (err as Error).message, 'ri-error-warning-line'); return false; }
      },
      person: id => state.people.find(p => p.id === id), reload, toast,
      addTask: (title, tag, assignees, repeat) => add('tasks', { title, tag, assignees, repeat: repeat ?? undefined, today: dateKey(new Date()) }, repeat ? 'Repeating task added' : 'Task added', title, repeat ? 'ri-repeat-line' : 'ri-checkbox-circle-line'),
      updateTask: (id, p) => upd('tasks', 'tasks', id, p), deleteTask: id => del('tasks', 'tasks', id),
      addGrocery: (name, assignees = []) => add('groceries', { name, assignees }, 'Added to groceries', name, 'ri-shopping-basket-2-line'),
      updateGrocery: (id, p) => upd('groceries', 'groceries', id, p), deleteGrocery: id => del('groceries', 'groceries', id),
      clearGroceries: () => { patch(s => ({ ...s, groceries: s.groceries.filter(g => !g.done) })); api.del('/api/groceries?done=1').catch(fail('clear the list')); },
      saveSettings: p => { patch(s => ({ ...s, settings: { ...s.settings, ...p } })); api.put('/api/settings', p).then(reload).catch(fail('save settings')); },
      saveLayout: async layout => {
        try {
          await api.put('/api/settings', { layout });
          patch(s => ({ ...s, settings: { ...s.settings, layout } })); return true;
        } catch { toast('Could not save the wall', 'Your changes are still here. Check the connection and try again.', 'ri-error-warning-line'); return false; }
      },
      addPerson: async p => { await api.post('/api/people', p).catch(fail('add that person')); await reload(); },
      updatePerson: async (id, p) => { await api.patch(`/api/people/${id}`, p).catch(fail('save that person')); await reload(); },
      deletePerson: async id => { await api.del(`/api/people/${id}`).catch(fail('remove that person')); await reload(); },
      setCalendar: (id, p) => {
        patch(s => ({ ...s, calendars: s.calendars.map(c => (c.id === id ? { ...c, ...p } as typeof c : c)) }));
        api.patch(`/api/calendars/${id}`, p).catch(fail('save that calendar'));
      },
    };
  }, [state, me, offline, reload, setState, toast, eventsRev]);

  if (!value) return <div className="boot">{offline ? 'Cannot reach Homeboard. Retrying…' : 'Loading…'}</div>;
  return <Ctx.Provider value={value}>{children}<Toasts items={toasts} /></Ctx.Provider>;
}
