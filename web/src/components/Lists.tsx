import { useState } from 'react';
import type { Grocery, Tag, Task } from '../lib/types';

const TAGS: Record<Tag, string> = { today: 'Today', week: 'This week', backlog: 'Backlog' };
const MOVES: Record<Tag, Tag[]> = { today: ['week'], week: ['today'], backlog: ['today', 'week'] };

interface Props {
  tasks: Task[]; groceries: Grocery[];
  onTask: (id: string, patch: Partial<Task>) => void;
  onGrocery: (id: string, patch: Partial<Grocery>) => void;
  onAddGrocery: (name: string) => void;
  onClearGroceries: () => void;
}

/** Tasks and groceries in one widget, one tap apart. */
export function Lists({ tasks, groceries, onTask, onGrocery, onAddGrocery, onClearGroceries }: Props) {
  const [panel, setPanel] = useState<'tasks' | 'groceries'>('tasks');
  const [tag, setTag] = useState<Tag>('today');
  const [draft, setDraft] = useState('');
  const open = (t: Tag) => tasks.filter(x => x.tag === t && !x.done).length;
  const shown = tasks.filter(t => t.tag === tag).sort((a, b) => Number(a.done) - Number(b.done) || a.created - b.created);
  const groc = [...groceries].sort((a, b) => Number(a.done) - Number(b.done) || b.created - a.created);
  const left = groceries.filter(g => !g.done).length;

  return (
    <section className="card wl-w" style={{ '--cs': 3, '--rs': 3 } as React.CSSProperties} aria-label="Tasks and groceries">
      <div className="wl-h">
        <div className="wl-pill2" role="tablist" aria-label="List">
          <button className="chip" type="button" role="tab" aria-selected={panel === 'tasks'} aria-pressed={panel === 'tasks'} onClick={() => setPanel('tasks')}><i className="ri-checkbox-circle-line" aria-hidden="true" />Tasks <b>{open('today')}</b></button>
          <button className="chip" type="button" role="tab" aria-selected={panel === 'groceries'} aria-pressed={panel === 'groceries'} onClick={() => setPanel('groceries')}><i className="ri-shopping-basket-2-line" aria-hidden="true" />Groceries <b>{left}</b></button>
        </div>
      </div>

      {panel === 'tasks' ? (
        <div className="wl-panel">
          <div className="wl-tabs" role="group" aria-label="Task list">
            {(Object.keys(TAGS) as Tag[]).map(k => (
              <button key={k} className="chip" type="button" aria-pressed={tag === k} onClick={() => setTag(k)}>{TAGS[k]} <b>{open(k)}</b></button>
            ))}
          </div>
          <div className="wl-scroll">
            {shown.map(t => (
              <div key={t.id} className={`wl-task${t.done ? ' done' : ''}`}>
                <label className="check"><input type="checkbox" checked={t.done} onChange={e => { navigator.vibrate?.(8); onTask(t.id, { done: e.target.checked }); }} /><span className="box" /><span className="wl-tt">{t.title}</span></label>
                {!t.done && MOVES[t.tag].map(m => (
                  <button key={m} className="chip" type="button" aria-label={`Move to ${TAGS[m]}`} onClick={() => onTask(t.id, { tag: m })}>
                    <i className={m === 'today' ? 'ri-sun-line' : 'ri-calendar-2-line'} aria-hidden="true" />{TAGS[m]}
                  </button>
                ))}
              </div>
            ))}
            {!shown.length && <div className="wl-empty">Nothing in {TAGS[tag].toLowerCase()}.</div>}
          </div>
        </div>
      ) : (
        <div className="wl-panel">
          <form className="wl-add" onSubmit={e => { e.preventDefault(); if (draft.trim()) { onAddGrocery(draft.trim()); setDraft(''); } }}>
            <input className="input" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Add an item and press Enter" aria-label="Add a grocery item" />
            <button className="btn secondary icon" type="submit" aria-label="Add item"><i className="ri-add-line" aria-hidden="true" /></button>
          </form>
          <div className="wl-scroll">
            {groc.map(g => (
              <div key={g.id} className={`wl-g${g.done ? ' done' : ''}`}>
                <label className="check"><input type="checkbox" checked={g.done} onChange={e => { navigator.vibrate?.(8); onGrocery(g.id, { done: e.target.checked }); }} /><span className="box" /><span className="wl-tt">{g.name}</span></label>
              </div>
            ))}
            {!groc.length && <div className="wl-empty">The list is empty.</div>}
          </div>
          <div className="row between wl-foot"><span className="small muted">Shared with everyone at home</span><button className="btn ghost sm" type="button" onClick={onClearGroceries} disabled={!groceries.some(g => g.done)}>Clear ticked</button></div>
        </div>
      )}
    </section>
  );
}
