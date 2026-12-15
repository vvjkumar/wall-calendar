import { useEffect, useRef, useState } from 'react';
import { Dialog } from './Dialog';
import { AssigneePicker } from './People';
import { useData } from '../data';
import { RepeatPicker } from './RepeatPicker';
import type { Item, Repeat, Tag } from '../lib/types';

const TAGS: [Tag, string][] = [['today', 'Today'], ['week', 'This week'], ['backlog', 'Backlog']];

interface AddProps { open: boolean; onClose: () => void; kind?: 'task' | 'grocery' }

/** Add a task (and say who it is for: one person, several, or everyone) or a grocery (the whole household's, never one person's). */
export function QuickAdd({ open, onClose, kind: forced }: AddProps) {
  const { people, addTask, addGrocery } = useData();
  const [kind, setKind] = useState<'task' | 'grocery'>(forced ?? 'task');
  const [tag, setTag] = useState<Tag>('today');
  const [who, setWho] = useState<string[]>([]);
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { setText(''); setWho([]); setRepeat(null); setKind(forced ?? 'task'); setTimeout(() => input.current?.focus(), 60); } }, [open, forced]);
  const submit = () => {
    const v = text.trim(); if (!v) { input.current?.focus(); return; }
    if (kind === 'task') addTask(v, tag, who, repeat); else addGrocery(v);
    onClose();
  };
  return (
    <Dialog open={open} title="Quick add" sub="Goes straight onto the wall." onClose={onClose}
      foot={<><button className="btn ghost" type="button" onClick={onClose}>Cancel</button><button className="btn primary" type="button" onClick={submit}>Add</button></>}>
      {!forced && (
        <div className="wl-kind" role="group" aria-label="What to add">
          <button className="chip" type="button" aria-pressed={kind === 'task'} onClick={() => setKind('task')}><i className="ri-checkbox-circle-line" aria-hidden="true" />Task</button>
          <button className="chip" type="button" aria-pressed={kind === 'grocery'} onClick={() => setKind('grocery')}><i className="ri-shopping-basket-2-line" aria-hidden="true" />Grocery</button>
        </div>
      )}
      <form onSubmit={e => { e.preventDefault(); submit(); }}>
        <label className="field"><span className="label">{kind === 'task' ? 'Task' : 'Item'}</span>
          <input ref={input} className="input" value={text} onChange={e => setText(e.target.value)} placeholder={kind === 'task' ? 'What needs doing?' : 'What do we need?'} enterKeyHint="done" />
        </label>
      </form>
      {kind === 'task' && (
        <div className="wl-who" role="group" aria-label="When">
          {TAGS.map(([k, l]) => <button key={k} className="chip" type="button" aria-pressed={tag === k} onClick={() => setTag(k)}>{l}</button>)}
        </div>
      )}
      {kind === 'task' && <><p className="wl-label">Who is it for?</p><AssigneePicker people={people} value={who} onChange={setWho} /><p className="wl-label">Repeat</p><RepeatPicker value={repeat} onChange={setRepeat} /></>}
    </Dialog>
  );
}

/** Change an existing task or grocery: wording, list, people, or delete it. */
export function EditItem({ item, kind, onClose }: { item: Item | null; kind: 'task' | 'grocery'; onClose: () => void }) {
  const { people, updateTask, updateGrocery, deleteTask, deleteGrocery } = useData();
  const [title, setTitle] = useState(''), [tag, setTag] = useState<Tag>('today'), [who, setWho] = useState<string[]>([]), [repeat, setRepeat] = useState<Repeat | null>(null);
  useEffect(() => { if (item) { setTitle(item.title); setTag(item.tag); setWho(item.assignees); setRepeat(item.repeat ?? null); } }, [item?.id]);
  if (!item) return null;
  const save = () => {
    const p = { title: title.trim() || item.title, ...(kind === 'task' ? { tag, assignees: who, ...(JSON.stringify(repeat) !== JSON.stringify(item.repeat ?? null) ? { repeat } : {}) } : {}) };
    (kind === 'task' ? updateTask : updateGrocery)(item.id, p); onClose();
  };
  return (
    <Dialog open title={kind === 'task' ? 'Edit task' : 'Edit item'} onClose={onClose}
      foot={<><button className="btn ghost danger-text" type="button" onClick={() => { (kind === 'task' ? deleteTask : deleteGrocery)(item.id); onClose(); }}><i className="ri-delete-bin-line" aria-hidden="true" />Delete</button><span className="grow" /><button className="btn ghost" type="button" onClick={onClose}>Cancel</button><button className="btn primary" type="button" onClick={save}>Save</button></>}>
      <label className="field"><span className="label">{kind === 'task' ? 'Task' : 'Item'}</span><input className="input" value={title} onChange={e => setTitle(e.target.value)} /></label>
      {kind === 'task' && <div className="wl-who" role="group" aria-label="List">{TAGS.map(([k, l]) => <button key={k} className="chip" type="button" aria-pressed={tag === k} onClick={() => setTag(k)}>{l}</button>)}</div>}
      {kind === 'task' && <><p className="wl-label">Who is it for?</p><AssigneePicker people={people} value={who} onChange={setWho} /><p className="wl-label">Repeat</p><RepeatPicker value={repeat} onChange={setRepeat} /></>}
    </Dialog>
  );
}
