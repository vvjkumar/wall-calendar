import { useMemo, useRef, useState, useEffect } from 'react';
import { addDays, fmtLong, fmtTime, isoWeek, monthGrid, startOfWeek } from './lib/dates';
import { groupByDay } from './lib/events';
import { go } from './lib/router';
import { useEvents, useInterval, useNow, useWeather } from './hooks';
import { useData } from './data';
import { Banner } from './components/Banner';
import { Month } from './components/Month';
import { Week } from './components/Week';
import { Lists } from './components/Lists';
import { QuickAdd } from './components/QuickAdd';

const IDLE_MS = 2 * 60_000; // after two quiet minutes the wall returns to this week

/** The wall display: weather banner, this week, the month, and tasks and groceries. */
export default function Wall() {
  const now = useNow();
  const { state, offline } = useData();
  const today = useMemo(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()), [now.getFullYear(), now.getMonth(), now.getDate()]);
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [quick, setQuick] = useState(false);
  const idle = useRef(Date.now());

  useEffect(() => {
    const bump = () => { idle.current = Date.now(); };
    addEventListener('pointerdown', bump); addEventListener('keydown', bump);
    return () => { removeEventListener('pointerdown', bump); removeEventListener('keydown', bump); };
  }, []);
  useInterval(() => {
    if (Date.now() - idle.current < IDLE_MS || quick) return;
    setSelected(s => (+s === +today ? s : today)); setView(v => (v.y === today.getFullYear() && v.m === today.getMonth() ? v : { y: today.getFullYear(), m: today.getMonth() }));
  }, 15_000);

  /* Events cover the month on screen and the selected week, which can fall outside it */
  const weekStart = startOfWeek(selected);
  const grid = monthGrid(view.y, view.m);
  const from = new Date(Math.min(+grid[0], +weekStart));
  const to = addDays(new Date(Math.max(+grid[grid.length - 1], +addDays(weekStart, 6))), 1);
  const calKey = state.calendars.filter(c => c.enabled).map(c => c.id + c.personId).join(',') + state.accounts.length;
  const events = useEvents(from, to, calKey);
  const byDay = useMemo(() => groupByDay(events), [events]);

  const { place, units } = state.settings;
  const wx = useWeather(!!place, `${place?.lat},${place?.lon},${units}`);

  const pick = (d: Date) => { setSelected(d); setView({ y: d.getFullYear(), m: d.getMonth() }); };
  const navMonth = (delta: number) => { const d = new Date(view.y, view.m + delta, 1); setView({ y: d.getFullYear(), m: d.getMonth() }); };
  const backToToday = () => { setSelected(today); setView({ y: today.getFullYear(), m: today.getMonth() }); };
  const hasCalendar = state.accounts.length > 0 || state.demo;

  return (
    <div className="app">
      <header className="topbar">
        <div className="title"><h1 className="h3">{fmtLong(now)}</h1><p className="small muted">Week {isoWeek(now)}{offline && ' · offline, showing the last saved view'}</p></div>
        <div className="top-actions">
          <span className="clock" aria-label="Time">{fmtTime(now)}</span>
          <button className="icon-btn" type="button" aria-label="Set up the wall" onClick={() => go('/setup')}><i className="ri-settings-3-line" aria-hidden="true" /></button>
          <button className="btn luminary sm" type="button" onClick={() => setQuick(true)}><i className="ri-add-line" aria-hidden="true" /><span>Quick add</span></button>
        </div>
      </header>

      <main className="wl-board">
        <Banner wx={wx} units={units} hasPlace={!!place} onSetup={() => go('/setup')} />
        <Month view={view} today={today} selected={selected} byDay={byDay} onPick={pick} onNav={navMonth} onToday={backToToday} />
        <Week weekStart={weekStart} today={today} selected={selected} byDay={byDay} days={wx?.days ?? {}} people={state.people} hasCalendar={hasCalendar}
          onPick={pick} onBack={backToToday} onShift={w => pick(addDays(selected, 7 * w))} onSetup={() => go('/setup')} />
        <Lists />
      </main>

      <QuickAdd open={quick} onClose={() => setQuick(false)} />
    </div>
  );
}
