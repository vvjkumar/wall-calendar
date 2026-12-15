import { useMemo, useRef, useState, useEffect } from 'react';
import { addDays, fmtLong, fmtTime, isoWeek, monthGrid } from './lib/dates';
import { groupByDay } from './lib/events';
import { go } from './lib/router';
import { useEvents, useInterval, useNow, useWeather } from './hooks';
import { useData } from './data';
import { Banner } from './components/Banner';
import { Calendar } from './components/Calendar';
import { Agenda, type Jump } from './components/Agenda';
import { WeekWeather } from './components/WeekWeather';
import { Lists } from './components/Lists';
import { QuickAdd } from './components/QuickAdd';

const IDLE_MS = 2 * 60_000; // after two quiet minutes the wall returns to today

/** The wall display: weather banner on top; the calendar over an endless list of events; the week's weather; tasks and groceries. */
export default function Wall() {
  const now = useNow();
  const { state, offline, eventsRev } = useData();
  const today = useMemo(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()), [now.getFullYear(), now.getMonth(), now.getDate()]);
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [jump, setJump] = useState<Jump>({ date: today, n: 0 });
  const [quick, setQuick] = useState(false);
  const idle = useRef(Date.now());

  const pick = (d: Date) => {
    const t = +d < +today ? today : d; // nothing before today is listed
    setSelected(t); setView({ y: t.getFullYear(), m: t.getMonth() }); setJump(j => ({ date: t, n: j.n + 1 }));
  };
  const follow = (d: Date) => { setSelected(d); setView({ y: d.getFullYear(), m: d.getMonth() }); };
  const navMonth = (delta: number) => { const d = new Date(view.y, view.m + delta, 1); setView({ y: d.getFullYear(), m: d.getMonth() }); };

  useEffect(() => {
    const bump = () => { idle.current = Date.now(); };
    addEventListener('pointerdown', bump); addEventListener('keydown', bump);
    return () => { removeEventListener('pointerdown', bump); removeEventListener('keydown', bump); };
  }, []);
  useInterval(() => { if (Date.now() - idle.current > IDLE_MS && !quick && +selected !== +today) pick(today); }, 15_000);

  /* The dots in the calendar come from the six weeks on show */
  const gridStart = monthGrid(view.y, view.m)[0];
  const calKey = state.calendars.filter(c => c.enabled).map(c => c.id + c.personId).join(',') + state.accounts.length + ':' + eventsRev;
  const monthEvents = useEvents(gridStart, addDays(gridStart, 42), calKey);
  const dayCounts = useMemo(() => { const m = new Map<string, number>(); for (const [k, v] of groupByDay(monthEvents)) m.set(k, v.length); return m; }, [monthEvents]);

  const { place, units } = state.settings;
  const wx = useWeather(!!place, `${place?.lat},${place?.lon},${units}`);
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

      <main className="wl-board wl-cols3">
        <Banner wx={wx} units={units} hasPlace={!!place} onSetup={() => go('/setup')} />
        <div className="wl-stack wl-left">
          <Calendar view={view} today={today} selected={selected} counts={dayCounts} onPick={pick} onNav={navMonth} onToday={() => pick(today)} />
          <Agenda today={today} jump={jump} onVisible={follow} days={wx?.days ?? {}} version={calKey} hasCalendar={hasCalendar} onSetup={() => go('/setup')} />
        </div>
        <div className="wl-stack wl-mid">
          <WeekWeather wx={wx} today={today} hasPlace={!!place} onSetup={() => go('/setup')} />
        </div>
        <Lists />
      </main>

      <QuickAdd open={quick} onClose={() => setQuick(false)} date={selected} />
    </div>
  );
}
