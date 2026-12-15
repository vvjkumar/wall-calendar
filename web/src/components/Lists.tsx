import { useState } from 'react';
import { AvatarStack } from './People';
import { EditItem } from './QuickAdd';
import { useData } from '../data';
import { go } from '../lib/router';
import { useReorder, byPos } from '../lib/reorder';
import { GSORTS, sortGroceries, useGrocerySort, type GSort } from '../lib/gsort';
import type { Item, Tag } from '../lib/types';

const TAGS: Record<Tag, string> = { today: 'Today', week: 'This week', backlog: 'Backlog' };
const ORDER: Tag[] = ['today', 'week', 'backlog'];
const MOVES: Record<Tag, Tag> = { today: 'week', week: 'today', backlog: 'today' };

/** The wall's right-hand column: one tall widget, with Tasks and Groceries to tab between. */
export function Lists() {
  const { state } = useData();
  const [panel, setPanel] = useState<'tasks' | 'groceries'>('tasks');
  const [edit, setEdit] = useState<Item | null>(null);
  const todayOpen = state.tasks.filter(t => t.tag === 'today' && !t.done).length;
  return (
    <div className="wl-stack wl-lists">
      <section className="card wl-card wl-listcard" aria-label="Tasks and groceries">
        <div className="wl-h">
          <div className="wl-pill2" role="tablist" aria-label="List">
            <button className="chip" type="button" role="tab" aria-selected={panel === 'tasks'} aria-pressed={panel === 'tasks'} onClick={() => setPanel('tasks')}><i className="ri-checkbox-circle-line" aria-hidden="true" />Tasks <b>{todayOpen}</b></button>
            <button className="chip" type="button" role="tab" aria-selected={panel === 'groceries'} aria-pressed={panel === 'groceries'} onClick={() => setPanel('groceries')}><i className="ri-shopping-basket-2-line" aria-hidden="true" />Groceries</button>
          </div>
          <button className="icon-btn" type="button" aria-label="Open the full list" onClick={() => go(`/lists?tab=${panel}`)}><i className="ri-expand-diagonal-line" aria-hidden="true" /></button>
        </div>
        {panel === 'tasks' ? <TasksBody onEdit={setEdit} /> : <GroceriesBody onEdit={setEdit} />}
        <EditItem item={edit} kind={panel === 'tasks' ? 'task' : 'grocery'} onClose={() => setEdit(null)} />
      </section>
    </div>
  );
}

function TasksBody({ onEdit }: { onEdit: (i: Item) => void }) {
  const { state, people, updateTask } = useData();
  const { tasks } = state;
  const open = (t: Tag) => tasks.filter(x => x.tag === t && !x.done).length;
  const { dragId, drop, start, nudge } = useReorder();
  const rows = (t: Tag) => tasks.filter(x => x.tag === t && (!x.done || sameWeek(x.doneAt))).sort((a, b) => Number(a.done) - Number(b.done) || byPos(a, b));
  return (
    <div className="wl-scroll wl-groups">
      {ORDER.map(tag => {
        const list = rows(tag);
        if (!list.length && tag !== 'today') return null;
        return (
          <div className={`wl-grp${dragId && drop?.tag === tag && drop.before === null ? ' drop-end' : ''}`} key={tag} data-group={tag}>
            <div className="wl-gh"><b>{TAGS[tag]}</b><span>{open(tag)}</span></div>
            {list.map(t => (
              <div key={t.id} className={`wl-task${t.done ? ' done' : ''}${dragId && drop?.before === t.id ? ' drop-before' : ''}`} {...(t.done ? {} : { 'data-task': t.id })}>
                {!t.done && <Grip task={t} start={start} nudge={nudge} />}
                <label className="check"><input type="checkbox" checked={t.done} onChange={e => { navigator.vibrate?.(8); updateTask(t.id, { done: e.target.checked }); }} aria-label={`Done: ${t.title}`} /><span className="box" /></label>
                <button type="button" className="wl-tt-btn" onClick={() => onEdit(t)}><span className="wl-tt">{t.title}{t.repeat && <i className="ri-repeat-line wl-rep" role="img" aria-label="Repeats" />}</span></button>
                <AvatarStack people={people} ids={t.assignees} size={26} max={2} />
                {!t.done && (
                  <button className="chip" type="button" aria-label={`Move to ${TAGS[MOVES[t.tag]]}`} onClick={() => updateTask(t.id, { tag: MOVES[t.tag] })}><i className={MOVES[t.tag] === 'today' ? 'ri-sun-line' : 'ri-calendar-2-line'} aria-hidden="true" />{TAGS[MOVES[t.tag]]}</button>
                )}
              </div>
            ))}
            {!list.length && <div className="wl-none">{tag === 'today' ? 'Nothing for today.' : 'Nothing here.'}</div>}
          </div>
        );
      })}
    </div>
  );
}

function GroceriesBody({ onEdit }: { onEdit: (i: Item) => void }) {
  const { state, updateGrocery, addGrocery, clearGroceries } = useData();
  const [draft, setDraft] = useState('');
  const { groceries } = state;
  const [sort, setSort] = useGrocerySort();
  const shown = groceries.filter(g => !g.done || sameWeek(g.doneAt));
  const groc = [...sortGroceries(shown.filter(g => !g.done), sort), ...sortGroceries(shown.filter(g => g.done), sort)];
  return (
    <div className="wl-panel">
      <form className="wl-add" onSubmit={e => { e.preventDefault(); if (draft.trim()) { addGrocery(draft.trim()); setDraft(''); } }}>
        <input className="input" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Add an item and press Enter" aria-label="Add a grocery item" />
        <button className="btn secondary icon" type="submit" aria-label="Add item"><i className="ri-add-line" aria-hidden="true" /></button>
      </form>
      <SortBar sort={sort} onChange={setSort} />
      <div className="wl-scroll">
        {groc.map(g => (
          <div key={g.id} className={`wl-g${g.done ? ' done' : ''}`}>
            <label className="check"><input type="checkbox" checked={g.done} onChange={e => { navigator.vibrate?.(8); updateGrocery(g.id, { done: e.target.checked }); }} aria-label={`Got: ${g.title}`} /><span className="box" /></label>
            <button type="button" className="wl-tt-btn" onClick={() => onEdit(g)}><span className="wl-tt">{g.title}</span></button>
          </div>
        ))}
        {!groc.length && <div className="wl-empty">The list is empty.</div>}
      </div>
      <div className="row between wl-foot"><span /><button className="btn ghost sm" type="button" onClick={clearGroceries} disabled={!groceries.some(g => g.done)}>Clear ticked</button></div>
    </div>
  );
}

/** Done earlier this week (weeks run Sunday to Saturday). */
export function sameWeek(iso: string | null) {
  if (!iso) return false;
  const d = new Date(), start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  return new Date(iso) >= start;
}

/** The grip a task is dragged by (or moved with the arrow keys). */
export function Grip({ task, start, nudge }: { task: Item; start: ReturnType<typeof useReorder>['start']; nudge: ReturnType<typeof useReorder>['nudge'] }) {
  return <button type="button" className="grip" aria-label={`Reorder: ${task.title}. Drag, or use the up and down arrow keys.`} onPointerDown={e => start(e, task)} onKeyDown={e => nudge(e, task)}><i className="ri-draggable" aria-hidden="true" /></button>;
}

/** Newest, oldest or A to Z. */
export function SortBar({ sort, onChange }: { sort: GSort; onChange: (s: GSort) => void }) {
  return (
    <div className="g-sort" role="group" aria-label="Sort the list">
      <span>Sort</span>
      {GSORTS.map(([k, l]) => <button key={k} type="button" className="chip" aria-pressed={sort === k} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}
