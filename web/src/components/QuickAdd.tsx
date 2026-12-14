import { useEffect, useRef, useState } from 'react';
import { Dialog } from './Dialog';
import type { Tag } from '../lib/types';

interface Props { open: boolean; onClose: () => void; onTask: (title: string, tag: Tag) => void; onGrocery: (name: string) => void }

export function QuickAdd({ open, onClose, onTask, onGrocery }: Props) {
  const [kind, setKind] = useState<'task' | 'grocery'>('task');
  const [tag, setTag] = useState<Tag>('today');
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { setText(''); setTimeout(() => input.current?.focus(), 30); } }, [open]);
  const submit = () => {
    const v = text.trim(); if (!v) { input.current?.focus(); return; }
    if (kind === 'task') onTask(v, tag); else onGrocery(v);
    onClose();
  };
  return (
    <Dialog open={open} title="Quick add" sub="Goes straight onto the wall." onClose={onClose}
      foot={<><button className="btn ghost" type="button" onClick={onClose}>Cancel</button><button className="btn primary" type="button" onClick={submit}>Add</button></>}>
      <div className="wl-kind" role="group" aria-label="What to add">
        <button className="chip" type="button" aria-pressed={kind === 'task'} onClick={() => setKind('task')}><i className="ri-checkbox-circle-line" aria-hidden="true" />Task</button>
        <button className="chip" type="button" aria-pressed={kind === 'grocery'} onClick={() => setKind('grocery')}><i className="ri-shopping-basket-2-line" aria-hidden="true" />Grocery</button>
      </div>
      <form onSubmit={e => { e.preventDefault(); submit(); }}>
        <label className="field"><span className="label">{kind === 'task' ? 'Task' : 'Item'}</span>
          <input ref={input} className="input" value={text} onChange={e => setText(e.target.value)} placeholder={kind === 'task' ? 'What needs doing?' : 'What do we need?'} />
        </label>
      </form>
      {kind === 'task' && (
        <div className="wl-who" role="group" aria-label="When">
          {([['today', 'Today'], ['week', 'This week'], ['backlog', 'Backlog']] as [Tag, string][]).map(([k, l]) => (
            <button key={k} className="chip" type="button" aria-pressed={tag === k} onClick={() => setTag(k)}>{l}</button>
          ))}
        </div>
      )}
    </Dialog>
  );
}
