import { useState } from 'react';
import { AvatarStack } from './People';
import { EditItem } from './QuickAdd';
import { useData } from '../data';
import { go } from '../lib/router';
import type { Item, Tag } from '../lib/types';

const TAGS: Record<Tag, string> = { today: 'Today', week: 'This week', backlog: 'Backlog' };
const MOVES: Record<Tag, Tag[]> = { today: ['week'], week: ['today'], backlog: ['today', 'week'] };

/** The wall's Tasks and Groceries widget. The expand button, or the heading, opens the full page. */
export function Lists() {
  const { state, people, updateTask, updateGrocery, addGrocery, clearGroceries } = useData();
  const [panel, setPanel] = useState<'tasks' | 'groceries'>('tasks');
  const [tag, setTag] = useState<Tag>('today');
  const [draft, setDraft] = useState('');
  const [edit, setEdit] = useState<Item | null>(null);
  const { tasks, groceries } = state;
  const open = (t: Tag) => tasks.filter(x => x.tag === t && !x.done).length;
  const shown = tasks.filter(t => t.tag === tag && (!t.done || sameWeek(t.doneAt))).sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt));
  const groc = groceries.filter(g => !g.done || sameWeek(g.doneAt)).sort((a, b) => Number(a.done) - Number(b.done) || b.createdAt.localeCompare(a.createdAt));
  const left = groceries.filter(g => !g.done).length;

  return (
    <section className="card wl-w" style={{ '--cs': 3, '--rs': 3 } as React.CSSProperties} aria-label="Tasks and groceries">
      <div className="wl-h">
        <div className="wl-pill2" role="tablist" aria-label="List">
          <button className="chip" type="button" role="tab" aria-selected={panel === 'tasks'} aria-pressed={panel === 'tasks'} onClick={() => setPanel('tasks')}><i className="ri-checkbox-circle-line" aria-hidden="true" />Tasks <b>{open('today')}</b></button>
          <button className="chip" type="button" role="tab" aria-selected={panel === 'groceries'} aria-pressed={panel === 'groceries'} onClick={() => setPanel('groceries')}><i className="ri-shopping-basket-2-line" aria-hidden="true" />Groceries <b>{left}</b></button>
        </div>
        <button className="icon-btn" type="button" aria-label="Open the full list" onClick={() => go(`/lists?tab=${panel}`)}><i className="ri-expand-diagonal-line" aria-hidden="true" /></button>
      </div>

      {panel === 'tasks' ? (
        <div className="wl-panel">
          <div className="wl-tabs" role="group" aria-label="Task list">
            {(Object.keys(TAGS) as Tag[]).map(k => <button key={k} className="chip" type="button" aria-pressed={tag === k} onClick={() => setTag(k)}>{TAGS[k]} <b>{open(k)}</b></button>)}
          </div>
          <div className="wl-scroll">
            {shown.map(t => (
              <div key={t.id} className={`wl-task${t.done ? ' done' : ''}`}>
                <label className="check"><input type="checkbox" checked={t.done} onChange={e => { navigator.vibrate?.(8); updateTask(t.id, { done: e.target.checked }); }} /><span className="box" /></label>
                <button type="button" className="wl-tt-btn" onClick={() => setEdit(t)}><span className="wl-tt">{t.title}</span></button>
                <AvatarStack people={people} ids={t.assignees} size={26} max={2} />
                {!t.done && MOVES[t.tag].slice(0, 1).map(m => (
                  <button key={m} className="chip" type="button" aria-label={`Move to ${TAGS[m]}`} onClick={() => updateTask(t.id, { tag: m })}><i className={m === 'today' ? 'ri-sun-line' : 'ri-calendar-2-line'} aria-hidden="true" />{TAGS[m]}</button>
                ))}
              </div>
            ))}
            {!shown.length && <div className="wl-empty">Nothing in {TAGS[tag].toLowerCase()}.</div>}
          </div>
        </div>
      ) : (
        <div className="wl-panel">
          <form className="wl-add" onSubmit={e => { e.preventDefault(); if (draft.trim()) { addGrocery(draft.trim()); setDraft(''); } }}>
            <input className="input" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Add an item and press Enter" aria-label="Add a grocery item" />
            <button className="btn secondary icon" type="submit" aria-label="Add item"><i className="ri-add-line" aria-hidden="true" /></button>
          </form>
          <div className="wl-scroll">
            {groc.map(g => (
              <div key={g.id} className={`wl-g${g.done ? ' done' : ''}`}>
                <label className="check"><input type="checkbox" checked={g.done} onChange={e => { navigator.vibrate?.(8); updateGrocery(g.id, { done: e.target.checked }); }} /><span className="box" /></label>
                <button type="button" className="wl-tt-btn" onClick={() => setEdit(g)}><span className="wl-tt">{g.title}</span></button>
                {g.assignees.length > 0 && <AvatarStack people={people} ids={g.assignees} size={26} max={2} />}
              </div>
            ))}
            {!groc.length && <div className="wl-empty">The list is empty.</div>}
          </div>
          <div className="row between wl-foot"><span className="small muted">Shared with everyone at home</span><button className="btn ghost sm" type="button" onClick={clearGroceries} disabled={!groceries.some(g => g.done)}>Clear ticked</button></div>
        </div>
      )}
      <EditItem item={edit} kind={panel === 'tasks' ? 'task' : 'grocery'} onClose={() => setEdit(null)} />
    </section>
  );
}

/** Done earlier this week (weeks run Sunday to Saturday). */
export function sameWeek(iso: string | null) {
  if (!iso) return false;
  const d = new Date(), start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  return new Date(iso) >= start;
}
