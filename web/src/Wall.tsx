import { useMemo, useReducer, useRef, useState, useEffect } from 'react';
import { addDays, fmtLong, fmtTime, isoWeek, monthGrid } from './lib/dates';
import { groupByDay } from './lib/events';
import { go } from './lib/router';
import { useCars, useEnergy, useEvents, useInterval, useMoney, useNow, useWeather } from './hooks';
import { useData } from './data';
import type { Jump } from './components/Agenda';
import { Board } from './components/Board';
import { QuickAdd } from './components/QuickAdd';
import { WidgetGallery } from './components/WidgetGallery';
import { draftReducer, shownLayout } from './lib/draft';
import { META } from './lib/widgets';
import { WallContext, type WallCtx } from './widgets/context';

const IDLE_MS = 2 * 60_000; // after two quiet minutes the wall returns to today

/** The wall display: the date and time over a board of widgets. */
export default function Wall() {
  const now = useNow();
  const { state, offline, eventsRev, saveLayout } = useData();
  const today = useMemo(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()), [now.getFullYear(), now.getMonth(), now.getDate()]);
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [jump, setJump] = useState<Jump>({ date: today, n: 0 });
  const [quick, setQuick] = useState(false);
  const idle = useRef(Date.now());
  const [draft, edit] = useReducer(draftReducer, null);
  const [gallery, setGallery] = useState(false);
  const saving = useRef(false);
  const layout = shownLayout(draft, state.settings.layout);
  const editing = draft !== null;
  const startEdit = () => edit({ do: 'start', from: layout });
  const stopEdit = () => { setGallery(false); edit({ do: 'stop' }); };
  const finish = async () => {
    if (!draft || saving.current) return;
    saving.current = true;
    try { if (await saveLayout(draft)) stopEdit(); } finally { saving.current = false; }
  };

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
  useInterval(() => {
    if (editing && Date.now() - idle.current > IDLE_MS) { idle.current = Date.now(); finish(); } // left half-way: keep what was done
  }, 5_000);
  useInterval(() => { if (Date.now() - idle.current > IDLE_MS && !quick && !editing && +selected !== +today) pick(today); }, 15_000);

  /* The dots in the calendar come from the six weeks on show */
  const gridStart = monthGrid(view.y, view.m)[0];
  const calKey = state.calendars.filter(c => c.enabled).map(c => c.id + c.personId).join(',') + state.accounts.length + ':' + eventsRev;
  const monthEvents = useEvents(gridStart, addDays(gridStart, 42), calKey);
  const dayCounts = useMemo(() => { const m = new Map<string, number>(); for (const [k, v] of groupByDay(monthEvents)) m.set(k, v.length); return m; }, [monthEvents]);

  const { place, units } = state.settings;
  const wx = useWeather(!!place, `${place?.lat},${place?.lon},${units}`);
  const money = useMoney(layout.some(w => META[w.type].money));
  const cars = useCars(layout.some(w => w.type === 'car'));
  const energy = useEnergy(layout.some(w => w.type === 'powerwall'));
  const ctx: WallCtx = { money, cars, energy, now, today, selected, view, jump, counts: dayCounts, wx, calKey, pick, follow, navMonth };

  return (
    <div className="app">
      {editing ? (
        <header className="topbar">
          <div className="title"><h1 className="h3">Arrange the wall</h1><p className="small muted">Drag to move. Pull the corner to resize.</p></div>
          <div className="top-actions">
            <button className="btn secondary sm" type="button" onClick={() => setGallery(true)}><i className="ri-add-line" aria-hidden="true" /><span>Add widget</span></button>
            <button className="btn ghost sm" type="button" onClick={() => edit({ do: 'reset' })}>Reset</button>
            <button className="btn ghost sm" type="button" onClick={stopEdit}>Cancel</button>
            <button className="btn primary sm" type="button" onClick={finish}>Done</button>
          </div>
        </header>
      ) : (
        <header className="topbar">
          <div className="title"><h1 className="h3">{fmtLong(now)}</h1><p className="small muted">Week {isoWeek(now)}{offline && ' · offline, showing the last saved view'}</p></div>
          <div className="top-actions">
            <span className="clock" aria-label="Time">{fmtTime(now)}</span>
            <button className="icon-btn wl-edit" type="button" aria-label="Edit the wall" onClick={startEdit}><i className="ri-layout-masonry-line" aria-hidden="true" /></button>
            <button className="icon-btn" type="button" aria-label="Set up the wall" onClick={() => go('/setup')}><i className="ri-settings-3-line" aria-hidden="true" /></button>
            <button className="btn luminary sm" type="button" onClick={() => setQuick(true)}><i className="ri-add-line" aria-hidden="true" /><span>Quick add</span></button>
          </div>
        </header>
      )}

      <WallContext.Provider value={ctx}>
        <Board layout={layout} editing={editing} onMove={to => edit({ do: 'move', to })} onRemove={id => edit({ do: 'remove', id })} onConfig={(id, config) => edit({ do: 'config', id, config })}
          onAdd={() => { if (!editing) startEdit(); setGallery(true); }} />
      </WallContext.Provider>

      <WidgetGallery open={gallery} layout={layout} onClose={() => setGallery(false)}
        onAdd={type => { edit({ do: 'add', type, id: META[type].single ? type : `${type}-${Date.now().toString(36)}` }); setGallery(false); }} />
      <QuickAdd open={quick} onClose={() => setQuick(false)} date={selected} />
    </div>
  );
}
