import { useState } from 'react';
import { Avatar, AvatarStack } from './People';
import { EditItem, QuickAdd } from './QuickAdd';
import { sameWeek, Grip, SortBar } from './Lists';
import { useReorder, byPos } from '../lib/reorder';
import { sortGroceries, useGrocerySort } from '../lib/gsort';
import { useData } from '../data';
import { go } from '../lib/router';
import { describeRepeat } from '../lib/repeat';
import type { Item } from '../lib/types';

type Section = { key: string; title: string; icon: string; items: Item[]; done?: boolean };

/** Every task and grocery, with who it is for and what was finished this week. Used full screen on the wall and as the phone's list tabs. */
export function ListsView({ tab, compact }: { tab: 'tasks' | 'groceries'; compact: boolean }) {
  const { state, people, updateTask, updateGrocery, clearGroceries } = useData();
  const [who, setWho] = useState<string | null>(null);
  const [sec, setSec] = useState<string>(tab === 'tasks' ? 'today' : 'all');
  const [edit, setEdit] = useState<Item | null>(null);

  const mine = (i: Item) => tab === 'groceries' || !who || i.assignees.length === 0 || i.assignees.includes(who);
  const byDate = byPos;
  const { dragId, drop, start, nudge } = useReorder();
  const [gsort, setGsort] = useGrocerySort();
  const doneRecent = (list: Item[]) => list.filter(i => i.done && sameWeek(i.doneAt) && mine(i)).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  const tasks = state.tasks, groceries = state.groceries;

  const sections: Section[] = tab === 'tasks'
    ? [
        { key: 'today', title: 'Today', icon: 'ri-sun-line', items: tasks.filter(t => t.tag === 'today' && !t.done && mine(t)).sort(byDate) },
        { key: 'week', title: 'This week', icon: 'ri-calendar-2-line', items: tasks.filter(t => t.tag === 'week' && !t.done && mine(t)).sort(byDate) },
        { key: 'backlog', title: 'Backlog', icon: 'ri-inbox-line', items: tasks.filter(t => t.tag === 'backlog' && !t.done && mine(t)).sort(byDate) },
        { key: 'done', title: 'Done this week', icon: 'ri-check-double-line', items: doneRecent(tasks), done: true },
      ]
    : [
        /* One plain list for the household: what is left, then what was just ticked, struck through */
        { key: 'all', title: 'Groceries', icon: 'ri-shopping-basket-2-line', items: [...sortGroceries(groceries.filter(g => !g.done), gsort), ...doneRecent(groceries)] },
      ];
  const shown = compact ? sections.filter(s => s.key === (sections.some(x => x.key === sec) ? sec : sections[0].key)) : sections;
  const count = (id: string) => tasks.filter(i => !i.done && (i.assignees.length === 0 || i.assignees.includes(id))).length; // the same tasks the chip shows when tapped
  const update = tab === 'tasks' ? updateTask : updateGrocery;

  return (
    <>
      {tab === 'tasks' && <div className="lp-filters" role="group" aria-label="Show">
        <button type="button" className="chip" aria-pressed={!who} onClick={() => setWho(null)}><Avatar size={26} />Everyone</button>
        {people.map(p => (
          <button key={p.id} type="button" className="chip" aria-pressed={who === p.id} onClick={() => setWho(who === p.id ? null : p.id)}>
            <Avatar person={p} size={26} />{p.name}<b>{count(p.id)}</b>
          </button>
        ))}
      </div>}

      {tab === 'groceries' && <SortBar sort={gsort} onChange={setGsort} />}

      {compact && tab === 'tasks' && (
        <div className="lp-secs" role="group" aria-label="Section">
          {sections.map(s => <button key={s.key} type="button" className="chip" aria-pressed={shown[0].key === s.key} onClick={() => setSec(s.key)}>{s.title} <b>{s.items.length}</b></button>)}
        </div>
      )}

      <div className={`lp-cols${compact ? ' one' : ''}`} style={{ gridTemplateColumns: compact ? undefined : `repeat(${sections.length}, minmax(0, 1fr))` }}>
        {shown.map(s => (
          <section key={s.key} className={`lp-col${s.done ? ' is-done' : ''}${dragId && tab === 'tasks' && drop?.tag === s.key && drop.before === null ? ' drop-end' : ''}`} aria-label={s.title} {...(tab === 'tasks' && !s.done ? { 'data-group': s.key } : {})}>
            {!compact && tab === 'tasks' && <div className="lp-col-h"><i className={s.icon} aria-hidden="true" /><h2 className="h3">{s.title}</h2><span className="badge">{s.items.length}</span></div>}
            <div className="lp-rows">
              {s.items.map(i => (
                <div key={i.id} className={`wl-task lp-row${i.done ? ' done' : ''}${dragId && drop?.before === i.id ? ' drop-before' : ''}`} {...(tab === 'tasks' && !i.done ? { 'data-task': i.id } : {})}>
                  {tab === 'tasks' && !i.done && <Grip task={i} start={start} nudge={nudge} />}
                  <label className="check"><input type="checkbox" checked={i.done} onChange={e => { navigator.vibrate?.(8); update(i.id, { done: e.target.checked }); }} aria-label={`${i.done ? 'Not done' : 'Done'}: ${i.title}`} /><span className="box" /></label>
                  <button type="button" className="wl-tt-btn" onClick={() => setEdit(i)}>
                    <span className="wl-tt">{i.title}</span>
                    {i.done && i.doneAt && tab === 'tasks' && <small className="lp-when">{new Date(i.doneAt).toLocaleDateString('en-US', { weekday: 'long' })}</small>}
                    {!i.done && tab === 'tasks' && <small className="lp-who">{i.assignees.length ? i.assignees.map(id => people.find(p => p.id === id)?.name).filter(Boolean).join(', ') : 'Everyone'}{i.repeat && <> &middot; <i className="ri-repeat-line" aria-hidden="true" /> {describeRepeat(i.repeat)}</>}</small>}
                  </button>
                  {tab === 'tasks' && <AvatarStack people={people} ids={i.assignees} size={30} max={3} />}
                </div>
              ))}
              {!s.items.length && <div className="wl-empty">{tab === 'groceries' ? 'The list is empty.' : s.done ? 'Nothing finished yet this week.' : 'All clear.'}</div>}
            </div>
            {tab === 'groceries' && s.items.some(i => i.done) && <button className="btn ghost sm lp-clear" type="button" onClick={clearGroceries}>Clear ticked</button>}
          </section>
        ))}
      </div>
      <EditItem item={edit} kind={tab === 'tasks' ? 'task' : 'grocery'} onClose={() => setEdit(null)} />
    </>
  );
}

/** The full-screen page the wall opens when you tap the Tasks and Groceries widget. */
export function ListsPage({ compact }: { compact: boolean }) {
  const [tab, setTab] = useState<'tasks' | 'groceries'>(() => (new URLSearchParams(location.search).get('tab') === 'groceries' ? 'groceries' : 'tasks'));
  const [add, setAdd] = useState(false);
  return (
    <div className="page">
      <header className="page-top">
        <button className="icon-btn" type="button" aria-label="Back to the wall" onClick={() => go('/')}><i className="ri-arrow-left-line" aria-hidden="true" /></button>
        <h1 className="h3">Tasks and groceries</h1>
        <div className="wl-pill2" role="tablist" aria-label="List">
          <button className="chip" type="button" role="tab" aria-pressed={tab === 'tasks'} onClick={() => setTab('tasks')}><i className="ri-checkbox-circle-line" aria-hidden="true" />Tasks</button>
          <button className="chip" type="button" role="tab" aria-pressed={tab === 'groceries'} onClick={() => setTab('groceries')}><i className="ri-shopping-basket-2-line" aria-hidden="true" />Groceries</button>
        </div>
        <span className="grow" />
        <button className="btn luminary sm" type="button" onClick={() => setAdd(true)}><i className="ri-add-line" aria-hidden="true" /><span>Add</span></button>
      </header>
      <div className="page-body"><ListsView tab={tab} compact={compact} /></div>
      <QuickAdd open={add} onClose={() => setAdd(false)} kind={tab === 'tasks' ? 'task' : 'grocery'} />
    </div>
  );
}
