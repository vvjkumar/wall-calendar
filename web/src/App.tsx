import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './lib/api';
import { addDays, fmtLong, fmtTime, isoWeek, monthGrid, startOfWeek } from './lib/dates';
import { groupByDay } from './lib/events';
import { useAppState, useEvents, useInterval, useKiosk, useNow, useWeather } from './hooks';
import type { Grocery, Settings, Tag, Task } from './lib/types';
import { Banner } from './components/Banner';
import { Month } from './components/Month';
import { Week } from './components/Week';
import { Lists } from './components/Lists';
import { QuickAdd } from './components/QuickAdd';
import { Setup, type ThemePref } from './components/Setup';
import { Toasts, type ToastMsg } from './components/Dialog';

const IDLE_MS = 2 * 60_000; // after two quiet minutes the wall returns to this week

function applyTheme(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'night' : 'dawn';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}
const readTheme = (): ThemePref => { try { return (localStorage.getItem('hb-theme') as ThemePref) || 'light'; } catch { return 'light'; } };

export default function App() {
  useKiosk();
  const now = useNow();
  const { state, setState, reload, offline } = useAppState();
  const today = useMemo(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()), [now.getFullYear(), now.getMonth(), now.getDate()]);

  const [selected, setSelected] = useState(today);
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [quick, setQuick] = useState(false);
  const [setup, setSetup] = useState(false);
  const [theme, setThemePref] = useState<ThemePref>(readTheme);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const idle = useRef(Date.now());

  useEffect(() => { applyTheme(theme); }, [theme]);
  const setTheme = (t: ThemePref) => { try { localStorage.setItem('hb-theme', t); } catch { /* private mode */ } setThemePref(t); };

  const toast = useCallback((title: string, desc?: string, icon?: string) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, title, desc, icon }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3500);
  }, []);

  /* Back from Google, and first-run onboarding */
  useEffect(() => {
    const p = new URLSearchParams(location.search), g = p.get('google');
    if (g) {
      history.replaceState(null, '', location.pathname);
      if (g === 'connected') { toast('Google Calendar connected', undefined, 'ri-google-fill'); reload(); setSetup(true); }
      else toast('Google sign-in was cancelled', undefined, 'ri-error-warning-line');
    }
  }, []);
  useEffect(() => {
    if (!state || state.demo || state.settings.place) return;
    let seen = false; try { seen = !!localStorage.getItem('hb-welcomed'); } catch { /* ignore */ }
    if (!seen) setSetup(true);
  }, [state?.settings.place, state?.demo]);
  const closeSetup = () => { setSetup(false); try { localStorage.setItem('hb-welcomed', '1'); } catch { /* ignore */ } };

  /* Return to this week when nobody has touched the screen for a while */
  useEffect(() => {
    const bump = () => { idle.current = Date.now(); };
    addEventListener('pointerdown', bump); addEventListener('keydown', bump);
    return () => { removeEventListener('pointerdown', bump); removeEventListener('keydown', bump); };
  }, []);
  useInterval(() => {
    if (Date.now() - idle.current < IDLE_MS || setup || quick) return;
    setSelected(s => (+s === +today ? s : today)); setView(v => (v.y === today.getFullYear() && v.m === today.getMonth() ? v : { y: today.getFullYear(), m: today.getMonth() }));
  }, 15_000);

  /* Events cover the month on screen and the selected week, which can fall outside it */
  const weekStart = startOfWeek(selected);
  const grid = monthGrid(view.y, view.m);
  const from = new Date(Math.min(+grid[0], +weekStart));
  const to = addDays(new Date(Math.max(+grid[grid.length - 1], +addDays(weekStart, 6))), 1);
  const calKey = `${state?.google.connected}|${state?.settings.calendarIds.join(',')}`;
  const events = useEvents(from, to, calKey);
  const byDay = useMemo(() => groupByDay(events), [events]);

  const place = state?.settings.place, units = state?.settings.units ?? 'f';
  const wx = useWeather(!!place, `${place?.lat},${place?.lon},${units}`);

  const pick = (d: Date) => { setSelected(d); setView({ y: d.getFullYear(), m: d.getMonth() }); };
  const navMonth = (delta: number) => { const d = new Date(view.y, view.m + delta, 1); setView({ y: d.getFullYear(), m: d.getMonth() }); };
  const backToToday = () => { setSelected(today); setView({ y: today.getFullYear(), m: today.getMonth() }); };

  /* ───────── Changes: applied at once, saved to the server, re-read if the save fails ───────── */
  const patch = (fn: (s: NonNullable<typeof state>) => NonNullable<typeof state>) => setState(s => (s ? fn(s) : s));
  const updateTask = (id: string, p: Partial<Task>) => {
    patch(s => ({ ...s, tasks: s.tasks.map(t => (t.id === id ? { ...t, ...p } : t)) }));
    api.patch(`/api/tasks/${id}`, p).catch(reload);
  };
  const addTask = async (title: string, tag: Tag) => {
    const t = await api.post<Task>('/api/tasks', { title, tag }).catch(() => null);
    if (!t) return toast('Could not save that task', 'Check the connection.', 'ri-error-warning-line');
    patch(s => ({ ...s, tasks: [...s.tasks, t] })); toast('Task added', title, 'ri-checkbox-circle-line');
  };
  const updateGrocery = (id: string, p: Partial<Grocery>) => {
    patch(s => ({ ...s, groceries: s.groceries.map(g => (g.id === id ? { ...g, ...p } : g)) }));
    api.patch(`/api/groceries/${id}`, p).catch(reload);
  };
  const addGrocery = async (name: string) => {
    const g = await api.post<Grocery>('/api/groceries', { name }).catch(() => null);
    if (!g) return toast('Could not save that item', 'Check the connection.', 'ri-error-warning-line');
    patch(s => ({ ...s, groceries: [...s.groceries, g] })); toast('Added to groceries', name, 'ri-shopping-basket-2-line');
  };
  const clearGroceries = () => {
    patch(s => ({ ...s, groceries: s.groceries.filter(g => !g.done) }));
    api.del('/api/groceries?done=1').catch(reload);
  };
  const saveSettings = (p: Partial<Settings>) => {
    patch(s => ({ ...s, settings: { ...s.settings, ...p } }));
    api.put('/api/settings', p).then(reload).catch(reload);
  };

  if (!state) return <div className="boot">{offline ? 'Cannot reach the Homeboard server. Retrying…' : 'Loading…'}</div>;
  const hasCalendar = state.google.connected || state.demo;

  return (
    <div className="app">
      <header className="topbar">
        <div className="title"><h1 className="h3">{fmtLong(now)}</h1><p className="small muted">Week {isoWeek(now)}{offline && ' · offline, showing the last saved view'}</p></div>
        <div className="top-actions">
          <span className="clock" aria-label="Time">{fmtTime(now)}</span>
          <button className="icon-btn" type="button" aria-label="Set up the wall" onClick={() => setSetup(true)}><i className="ri-settings-3-line" aria-hidden="true" /></button>
          <button className="btn luminary sm" type="button" onClick={() => setQuick(true)}><i className="ri-add-line" aria-hidden="true" /><span>Quick add</span></button>
        </div>
      </header>

      <main className="wl-board">
        <Banner wx={wx} units={units} hasPlace={!!place} onSetup={() => setSetup(true)} />
        <Month view={view} today={today} selected={selected} byDay={byDay} onPick={pick} onNav={navMonth} onToday={backToToday} />
        <Week weekStart={weekStart} today={today} selected={selected} byDay={byDay} days={wx?.days ?? {}} hasCalendar={hasCalendar} onPick={pick} onBack={backToToday} onShift={w => pick(addDays(selected, 7 * w))} onSetup={() => setSetup(true)} />
        <Lists tasks={state.tasks} groceries={state.groceries} onTask={updateTask} onGrocery={updateGrocery} onAddGrocery={addGrocery} onClearGroceries={clearGroceries} />
      </main>

      <QuickAdd open={quick} onClose={() => setQuick(false)} onTask={addTask} onGrocery={addGrocery} />
      <Setup open={setup} onClose={closeSetup} state={state} onSettings={saveSettings} onReload={reload} theme={theme} onTheme={setTheme} toast={toast} />
      <Toasts items={toasts} />
    </div>
  );
}
