import { useMemo, useState } from 'react';
import { addDays, dateKey, DOW, fmtShort, fmtTime, sameDay, startOfWeek } from './lib/dates';
import { groupByDay } from './lib/events';
import { go } from './lib/router';
import { api } from './lib/api';
import { icon } from './lib/weather';
import { useEvents, useNow, useWeather } from './hooks';
import { useData } from './data';
import { Avatar } from './components/People';
import { ListsView } from './components/ListsPage';
import { QuickAdd, EditItem } from './components/QuickAdd';
import type { ThemePref } from './components/Setup';
import type { Item } from './lib/types';

type Tab = 'today' | 'tasks' | 'groceries' | 'more';
const TABS: [Tab, string, string][] = [['today', 'Today', 'ri-sun-line'], ['tasks', 'Tasks', 'ri-checkbox-circle-line'], ['groceries', 'Groceries', 'ri-shopping-basket-2-line'], ['more', 'Family', 'ri-group-line']];

/** The phone companion: today at a glance, tasks, groceries, and the family. Installs to the Home Screen from Safari. */
export default function Phone({ theme, onTheme }: { theme: ThemePref; onTheme: (t: ThemePref) => void }) {
  const [tab, setTab] = useState<Tab>('today');
  const [add, setAdd] = useState(false);
  const { state } = useData();
  const open = state.tasks.filter(t => !t.done && t.tag === 'today').length, toGet = state.groceries.filter(g => !g.done).length;
  const addKind = tab === 'tasks' ? 'task' : tab === 'groceries' ? 'grocery' : undefined;

  return (
    <div className="ph">
      <main className="ph-main" key={tab}>
        {tab === 'today' && <Today onAdd={() => setAdd(true)} onTasks={() => setTab('tasks')} />}
        {tab === 'tasks' && (
          <>
            <Hero eyebrow="Tasks" figure={open} unit={open === 1 ? 'task today' : 'tasks today'} onAdd={() => setAdd(true)} />
            <ListsView tab="tasks" compact />
          </>
        )}
        {tab === 'groceries' && <Groceries toGet={toGet} onAdd={() => setAdd(true)} />}
        {tab === 'more' && <More theme={theme} onTheme={onTheme} />}
      </main>
      <nav className="ph-tabs" aria-label="Sections">
        {TABS.map(([k, l, ic]) => (
          <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
            <i className={tab === k ? ic.replace('-line', '-fill') : ic} aria-hidden="true" /><span>{l}</span>
          </button>
        ))}
      </nav>
      <QuickAdd open={add} onClose={() => setAdd(false)} kind={addKind} />
    </div>
  );
}

function Hero({ eyebrow, figure, unit, onAdd }: { eyebrow: string; figure: number; unit: string; onAdd: () => void }) {
  return (
    <section className="card feature ph-hero">
      <div className="ph-hero-row">
        <div><span className="eyebrow">{eyebrow}</span><div className="ph-fig"><b>{figure}</b><span>{unit}</span></div></div>
        <button className="btn primary" type="button" onClick={onAdd}><i className="ri-add-line" aria-hidden="true" />Add</button>
      </div>
    </section>
  );
}

function Today({ onAdd, onTasks }: { onAdd: () => void; onTasks: () => void }) {
  const now = useNow(30_000);
  const { state, people, updateTask } = useData();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [selected, setSelected] = useState(today);
  const ws = startOfWeek(selected);
  const events = useEvents(ws, addDays(ws, 7), state.calendars.filter(c => c.enabled).map(c => c.id + c.personId).join(',') + state.accounts.length);
  const byDay = useMemo(() => groupByDay(events), [events]);
  const { place, units } = state.settings;
  const wx = useWeather(!!place, `${place?.lat},${place?.lon},${units}`);
  const list = byDay.get(dateKey(selected)) ?? [];
  const next = (byDay.get(dateKey(today)) ?? []).find(e => !e.allDay && new Date(e.start) > now);
  const todays = state.tasks.filter(t => t.tag === 'today' && !t.done).slice(0, 4);
  const hasCal = state.accounts.length > 0 || state.demo;

  return (
    <>
      <section className="card feature ph-hero">
        <div className="ph-hero-row">
          <div>
            <span className="eyebrow">{now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            {wx ? (
              <div className="ph-wx"><i className={icon(wx.now.code, wx.now.day)} aria-hidden="true" /><b>{wx.now.temp}&deg;</b><div><span>{wx.condition}</span><small>High {wx.now.hi} &middot; Low {wx.now.lo}</small></div></div>
            ) : <div className="ph-wx"><div><span>{place ? 'Loading the forecast…' : 'No city set yet'}</span>{!place && <small>Add one in Family, then Set up</small>}</div></div>}
          </div>
          <button className="btn primary" type="button" onClick={onAdd}><i className="ri-add-line" aria-hidden="true" />Add</button>
        </div>
        {wx && <p className="ph-sum">{wx.summary}</p>}
        {next && <div className="ph-next"><small>Next, {fmtTime(new Date(next.start))}</small><b>{next.title}</b></div>}
      </section>

      <div className="ph-days" role="group" aria-label="Day">
        {Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map(d => {
          const w = wx?.days[dateKey(d)], n = byDay.get(dateKey(d))?.length ?? 0;
          return (
            <button key={dateKey(d)} type="button" className={sameDay(d, today) ? 'is-today' : ''} aria-pressed={sameDay(d, selected)} onClick={() => setSelected(d)} aria-label={`${d.toDateString()}, ${n} events`}>
              <small>{DOW[d.getDay()]}</small><b>{d.getDate()}</b>{w ? <i className={icon(w.code)} aria-hidden="true" /> : <i />}<span className="ph-dot" data-n={Math.min(n, 3)} />
            </button>
          );
        })}
      </div>

      <section className="ph-sec">
        <div className="ph-sec-h"><h2 className="h3">{sameDay(selected, today) ? 'Today' : selected.toLocaleDateString('en-US', { weekday: 'long' })}</h2><span className="muted small">{fmtShort(selected)}</span></div>
        {list.map(e => (
          <div className="ph-ev" key={e.id}>
            <span className="ph-ev-t">{e.allDay ? 'All day' : fmtTime(new Date(e.start))}</span>
            <b>{e.title}</b>
            {e.personId && <Avatar person={people.find(p => p.id === e.personId)} size={28} />}
          </div>
        ))}
        {!list.length && <div className="wl-empty">{hasCal ? 'Nothing planned.' : 'No calendar connected yet.'}</div>}
      </section>

      <section className="ph-sec">
        <div className="ph-sec-h"><h2 className="h3">Tasks today</h2><button className="btn ghost sm" type="button" onClick={onTasks}>See all</button></div>
        {todays.map(t => (
          <div className="wl-task" key={t.id}>
            <label className="check"><input type="checkbox" checked={t.done} onChange={e => { navigator.vibrate?.(8); updateTask(t.id, { done: e.target.checked }); }} aria-label={`Done: ${t.title}`} /><span className="box" /></label>
            <span className="wl-tt-btn"><span className="wl-tt">{t.title}</span></span>
            <span className="pstack">{(t.assignees.length ? t.assignees : [null]).slice(0, 2).map((id, i) => <Avatar key={id ?? i} person={people.find(p => p.id === id)} size={28} />)}</span>
          </div>
        ))}
        {!todays.length && <div className="wl-empty">Nothing left for today.</div>}
      </section>
    </>
  );
}

function Groceries({ toGet, onAdd }: { toGet: number; onAdd: () => void }) {
  const { addGrocery } = useData();
  const [draft, setDraft] = useState('');
  return (
    <>
      <Hero eyebrow="Groceries" figure={toGet} unit="to get" onAdd={onAdd} />
      <form className="wl-add ph-add" onSubmit={e => { e.preventDefault(); if (draft.trim()) { addGrocery(draft.trim()); setDraft(''); } }}>
        <input className="input" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Add an item" aria-label="Add a grocery item" enterKeyHint="done" />
        <button className="btn secondary icon" type="submit" aria-label="Add item"><i className="ri-add-line" aria-hidden="true" /></button>
      </form>
      <ListsView tab="groceries" compact />
    </>
  );
}

function More({ theme, onTheme }: { theme: ThemePref; onTheme: (t: ThemePref) => void }) {
  const { people, state, me } = useData();
  const [edit, setEdit] = useState<Item | null>(null);
  const open = (id: string) => state.tasks.filter(t => !t.done && t.assignees.includes(id)).length;
  return (
    <>
      <section className="card feature ph-hero ph-id">
        <span className="eyebrow">Family</span>
        <div className="ph-faces">{people.map(p => <Avatar key={p.id} person={p} size={52} />)}</div>
        <p className="ph-sum">{me.name ? `Signed in as ${me.name}` : me.kind === 'display' ? 'This is a connected display' : 'Signed in'}</p>
      </section>
      <section className="ph-sec">
        {people.map(p => (
          <div className="wl-line" key={p.id}><Avatar person={p} size={40} /><div className="grow"><b>{p.name}</b><small>{open(p.id)} open task{open(p.id) === 1 ? '' : 's'}</small></div></div>
        ))}
        <button className="btn secondary block" type="button" onClick={() => go('/setup')}><i className="ri-settings-3-line" aria-hidden="true" />Set up family, calendars and weather</button>
        <button className="btn secondary block" type="button" onClick={() => { go('/setup'); setTimeout(() => document.getElementById('displays')?.scrollIntoView({ behavior: 'smooth' }), 200); }}><i className="ri-tv-2-line" aria-hidden="true" />Connect a wall display</button>
        <div className="row between"><b>Theme</b><div className="wl-seg" role="group" aria-label="Theme">{(['light', 'dark', 'auto'] as ThemePref[]).map(t => <button key={t} type="button" aria-pressed={theme === t} onClick={() => onTheme(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div></div>
        {!me.demo && <button className="btn ghost block danger-text" type="button" onClick={async () => { await api.post('/auth/logout'); location.href = '/'; }}>Sign out</button>}
      </section>
      <EditItem item={edit} kind="task" onClose={() => setEdit(null)} />
    </>
  );
}
