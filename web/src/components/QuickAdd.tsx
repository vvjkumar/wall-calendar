import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog } from './Dialog';
import { AssigneePicker } from './People';
import { useData } from '../data';
import { RepeatPicker } from './RepeatPicker';
import { dateKey } from '../lib/dates';
import type { Item, Repeat, Tag } from '../lib/types';

const TAGS: [Tag, string][] = [['today', 'Today'], ['week', 'This week'], ['backlog', 'Backlog']];

type Kind = 'task' | 'grocery' | 'event';
interface AddProps { open: boolean; onClose: () => void; kind?: 'task' | 'grocery'; initial?: Kind; date?: Date }
const pad2 = (n: number) => String(n).padStart(2, '0');

/** Add a task (and say who it is for: one person, several, or everyone) or a grocery (the whole household's, never one person's). */
export function QuickAdd({ open, onClose, kind: forced, initial, date }: AddProps) {
  const { people, addTask, addGrocery, addEvent, state, me } = useData();
  const [kind, setKind] = useState<Kind>(forced ?? initial ?? 'task');
  const [day, setDay] = useState(dateKey(new Date())), [lastDay, setLastDay] = useState(day), [allDay, setAllDay] = useState(false), [start, setStart] = useState('09:00'), [end, setEnd] = useState('10:00'), [cal, setCal] = useState('');
  const writable = useMemo(() => state.calendars.filter(c => c.enabled && c.canAdd), [state.calendars]);
  const [tag, setTag] = useState<Tag>('today');
  const [who, setWho] = useState<string[]>([]);
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) {
      setText(''); setWho([]); setRepeat(null); setKind(forced ?? initial ?? 'task'); setDay(dateKey(date ?? new Date())); setLastDay(dateKey(date ?? new Date())); setAllDay(false);
      const n = new Date(), h = Math.min(22, n.getHours() + 1); setStart(`${pad2(h)}:00`); setEnd(`${pad2(h + 1)}:00`);
      setTimeout(() => input.current?.focus(), 60);
    }
  }, [open, forced, initial]);
  useEffect(() => {
    if (cal && writable.some(c => c.id === cal)) return;
    let saved = ''; try { saved = localStorage.getItem('hb-cal') || ''; } catch { /* private mode */ }
    setCal(writable.find(c => c.id === saved)?.id ?? writable[0]?.id ?? '');
  }, [writable, cal]);
  const pick = (k: Kind) => { if (k !== kind) { setKind(k); setRepeat(null); } }; // tasks and events count from different dates
  const backwards = !!day && !!lastDay && lastDay < day;
  const moveTo = (v: string) => { // moving the first day keeps the event as long as it was
    const by = Date.parse(v) - Date.parse(day), to = new Date(Date.parse(lastDay) + by);
    setDay(v); if (v) setLastDay(isNaN(+to) || backwards ? v : to.toISOString().slice(0, 10));
  };
  const submit = async () => {
    const v = text.trim(); if (!v) { input.current?.focus(); return; }
    if (kind === 'event') {
      if (!cal || !day || backwards) return;
      try { localStorage.setItem('hb-cal', cal); } catch { /* private mode */ }
      if (await addEvent({ title: v, date: day, endDate: lastDay || day, allDay, start: allDay ? undefined : start, end: allDay ? undefined : end, calendarId: cal, repeat: repeat ?? undefined })) onClose();
      return;
    }
    if (kind === 'task') addTask(v, tag, who, repeat); else addGrocery(v);
    onClose();
  };
  return (
    <Dialog open={open} title="Quick add" sub={kind === 'event' ? 'Saved to Google Calendar.' : 'Goes straight onto the wall.'} onClose={onClose}
      foot={<><button className="btn ghost" type="button" onClick={onClose}>Cancel</button><button className="btn primary" type="button" onClick={submit} disabled={kind === 'event' && (!cal || !day || backwards)}>Add</button></>}>
      {!forced && (
        <div className="wl-kind" role="group" aria-label="What to add">
          <button className="chip" type="button" aria-pressed={kind === 'task'} onClick={() => pick('task')}><i className="ri-checkbox-circle-line" aria-hidden="true" />Task</button>
          <button className="chip" type="button" aria-pressed={kind === 'grocery'} onClick={() => pick('grocery')}><i className="ri-shopping-basket-2-line" aria-hidden="true" />Grocery</button>
          <button className="chip" type="button" aria-pressed={kind === 'event'} onClick={() => pick('event')}><i className="ri-calendar-event-line" aria-hidden="true" />Event</button>
        </div>
      )}
      <form onSubmit={e => { e.preventDefault(); submit(); }}>
        <label className="field"><span className="label">{kind === 'task' ? 'Task' : kind === 'event' ? 'Event' : 'Item'}</span>
          <input ref={input} className="input" value={text} onChange={e => setText(e.target.value)} placeholder={kind === 'task' ? 'What needs doing?' : kind === 'event' ? 'What is happening?' : 'What do we need?'} enterKeyHint="done" />
        </label>
      </form>
      {kind === 'event' && (
        <div className="ev-form">
          {writable.length === 0 ? (
            <div className="ev-note">
              <i className="ri-calendar-line" aria-hidden="true" />
              <div>
                {!state.accounts.length ? <b>No Google Calendar is connected yet.</b>
                  : state.accounts.some(a => a.canWrite) ? <b>None of your shown calendars can take new events.</b>
                  : <b>Homeboard can only read your calendar so far.</b>}
                <p className="small muted">{me.kind === 'person' ? 'Connect Google again and allow adding events. Your calendars stay as they are.' : 'Do this from a phone: open Setup, then connect Google Calendar.'}</p>
                {me.kind === 'person' && <a className="btn secondary sm" href="/auth/google?mode=calendar"><i className="ri-google-fill" aria-hidden="true" />{state.accounts.length ? 'Reconnect Google' : 'Connect Google Calendar'}</a>}
              </div>
            </div>
          ) : (
            <>
              <div className="ev-row">
                <label className="field"><span className="label">First day</span><input className="input" type="date" value={day} onChange={e => moveTo(e.target.value)} /></label>
                <label className="field"><span className="label">Last day</span><input className="input" type="date" min={day} value={lastDay} aria-invalid={backwards || undefined} onChange={e => setLastDay(e.target.value)} /></label>
              </div>
              {backwards && <p className="small danger-text" role="alert">The last day is before the first.</p>}
              <label className="ev-all">All day<span className="switch"><input type="checkbox" checked={allDay} onChange={e => setAllDay(e.target.checked)} /><span className="track" /></span></label>
              {!allDay && (
                <div className="ev-row">
                  <label className="field"><span className="label">Starts</span><input className="input" type="time" value={start} onChange={e => { setStart(e.target.value); if (lastDay <= day && end <= e.target.value) { const [h, m] = e.target.value.split(':').map(Number); setEnd(`${pad2(Math.min(23, h + 1))}:${pad2(m)}`); } }} /></label>
                  <label className="field"><span className="label">Ends</span><input className="input" type="time" value={end} onChange={e => setEnd(e.target.value)} /></label>
                </div>
              )}
              <p className="wl-label">Repeat</p><RepeatPicker value={repeat} onChange={setRepeat} date={day || dateKey(new Date())} />
              {writable.length > 1 && (
                <label className="field"><span className="label">Calendar</span>
                  <select className="input" value={cal} onChange={e => setCal(e.target.value)}>
                    {writable.map(c => <option key={c.id} value={c.id}>{c.name}{c.personId ? ` (${people.find(p => p.id === c.personId)?.name ?? ''})` : ''}</option>)}
                  </select>
                </label>
              )}
              {writable.length === 1 && <p className="small muted"><i className="ri-calendar-line" aria-hidden="true" /> {writable[0].name}</p>}
            </>
          )}
        </div>
      )}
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
