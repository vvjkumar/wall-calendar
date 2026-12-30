import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog } from './Dialog';
import { RepeatPicker } from './RepeatPicker';
import { useData } from '../data';
import { api } from '../lib/api';
import { repeatFrom } from '../lib/repeat';
import { addDays, dateKey, fmtLong, fmtTime, fromKey, pad } from '../lib/dates';
import type { CalEvent, Repeat } from '../lib/types';

/** The event as the form shows it: local days (the last one included) and times. */
function formOf(e: CalEvent) {
  if (e.allDay) {
    const day = e.start.slice(0, 10), last = dateKey(addDays(fromKey(e.end.slice(0, 10)), -1));
    return { day, lastDay: last < day ? day : last, allDay: true, start: '09:00', end: '10:00' };
  }
  const s = new Date(e.start), f = new Date(e.end), hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return { day: dateKey(s), lastDay: dateKey(f), allDay: false, start: hm(s), end: hm(f) };
}

/** Tap an event: change or delete it in Google Calendar, or just read it if its calendar is read only. */
export function EventDialog({ event, onClose }: { event: CalEvent; onClose: () => void }) {
  const { state, updateEvent, deleteEvent, toast } = useData();
  const calendar = state.calendars.find(c => c.id === event.calendarId);
  const canEdit = !!calendar?.canAdd && !!event.eventId;
  const [was] = useState(() => formOf(event));
  const [title, setTitle] = useState(event.title), [where, setWhere] = useState(event.location ?? '');
  const [f, setF] = useState(was);
  const [all, setAll] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(false);
  // How it repeats: asked of Google for a series; a single event does not yet. `picked` stays undefined until someone chooses.
  const [known, setKnown] = useState<{ date: string; repeat: Repeat | 'other' | null }>();
  const [picked, setPicked] = useState<Repeat | null>();
  useEffect(() => {
    if (!all || !event.seriesId || known) return;
    const q = new URLSearchParams({ calendarId: event.calendarId, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    api.get<NonNullable<typeof known>>(`/api/events/${encodeURIComponent(event.seriesId)}/repeat?${q}`).then(setKnown)
      .catch(e => toast('Could not see how it repeats', (e as Error).message, 'ri-error-warning-line'));
  }, [all]);
  const set = (p: Partial<typeof f>) => setF(x => ({ ...x, ...p }));
  const series = all ? event.seriesId : undefined;
  const days = series ? { day: was.day, lastDay: was.lastDay } : { day: f.day, lastDay: f.lastDay }; // a whole series keeps its dates
  const backwards = !days.day || !days.lastDay || days.lastDay < days.day;
  const moveTo = (v: string) => { // moving the first day keeps the event as long as it was
    const to = new Date(Date.parse(f.lastDay) + Date.parse(v) - Date.parse(f.day));
    set({ day: v, ...(v ? { lastDay: isNaN(+to) || f.lastDay < f.day ? v : to.toISOString().slice(0, 10) } : {}) });
  };
  const from = series ? known?.date : days.day || was.day;
  const before = series ? known?.repeat ?? null : null;
  const rule = picked !== undefined ? picked : before === 'other' ? null : before;
  const same = (r: Repeat | 'other' | null) => JSON.stringify(r && r !== 'other' && from ? repeatFrom(r, from) : r);
  const repeats = picked !== undefined && same(picked) !== same(before);
  const run = async (job: () => Promise<boolean>) => { setBusy(true); const ok = await job(); setBusy(false); if (ok) onClose(); };
  const save = () => {
    if (!title.trim() || backwards) return;
    const timing = days.day !== was.day || days.lastDay !== was.lastDay || f.allDay !== was.allDay || (!f.allDay && (f.start !== was.start || f.end !== was.end));
    const change = {
      ...(title.trim() !== event.title ? { title: title.trim() } : {}),
      ...(where.trim() !== (event.location ?? '') ? { location: where.trim() } : {}),
      ...(timing ? { when: { date: days.day, endDate: days.lastDay, allDay: f.allDay, start: f.allDay ? undefined : f.start, end: f.allDay ? undefined : f.end } } : {}),
    };
    const again = repeats ? { repeat: picked, ...(series ? { instance: event.eventId } : {}) } : {};
    if (!Object.keys(change).length && !repeats) return onClose();
    run(() => updateEvent(event.eventId!, { calendarId: event.calendarId, series, ...change, ...again }));
  };
  const remove = () => { if (!sure) return setSure(true); run(() => deleteEvent(series ?? event.eventId!, event.calendarId, event.title)); };

  const readOnly = () => {
    const when = event.allDay ? (was.lastDay === was.day ? `${fmtLong(fromKey(was.day))}, all day` : `${fmtLong(fromKey(was.day))} to ${fmtLong(fromKey(was.lastDay))}`)
      : `${fmtLong(new Date(event.start))}, ${fmtTime(new Date(event.start))} to ${was.lastDay === was.day ? '' : `${fmtLong(new Date(event.end))}, `}${fmtTime(new Date(event.end))}`;
    return (
      <div className="ev-form">
        <p>{when}</p>
        {event.location && <p><i className="ri-map-pin-line" aria-hidden="true" /> {event.location}</p>}
        <p className="small muted">{calendar ? `Homeboard can only read ${calendar.name}, so change this in Google Calendar.` : 'This is a sample event and cannot be changed.'}</p>
      </div>
    );
  };

  // portal: the event list's card would otherwise trap the dialog inside itself
  return createPortal(
    <Dialog open title={canEdit ? 'Edit event' : event.title} sub={canEdit ? `In ${calendar.name}. Changes go to Google Calendar.` : undefined} onClose={onClose}
      foot={canEdit
        ? <><button className="btn ghost danger-text" type="button" onClick={remove} disabled={busy}><i className="ri-delete-bin-line" aria-hidden="true" />{sure ? (series ? 'Delete all?' : 'Really delete?') : 'Delete'}</button><span className="grow" /><button className="btn ghost" type="button" onClick={onClose}>Cancel</button><button className="btn primary" type="button" onClick={save} disabled={busy || backwards || !title.trim()}>Save</button></>
        : <button className="btn primary" type="button" onClick={onClose}>Close</button>}>
      {!canEdit ? readOnly() : (
        <div className="ev-form">
          {event.seriesId && (
            <div className="wl-kind" role="group" aria-label="Which events to change">
              <button className="chip" type="button" aria-pressed={!all} onClick={() => { setAll(false); setSure(false); setPicked(undefined); }}>This event</button>
              <button className="chip" type="button" aria-pressed={all} onClick={() => { setAll(true); setSure(false); }}><i className="ri-repeat-line" aria-hidden="true" />All events</button>
            </div>
          )}
          <label className="field"><span className="label">Event</span><input className="input" value={title} onChange={e => setTitle(e.target.value)} /></label>
          {series ? <p className="small muted">Every event in the series keeps its own date. New times apply to all of them.</p> : (
            <div className="ev-row">
              <label className="field"><span className="label">First day</span><input className="input" type="date" value={f.day} onChange={e => moveTo(e.target.value)} /></label>
              <label className="field"><span className="label">Last day</span><input className="input" type="date" min={f.day} value={f.lastDay} aria-invalid={backwards || undefined} onChange={e => set({ lastDay: e.target.value })} /></label>
            </div>
          )}
          {backwards && <p className="small danger-text" role="alert">The last day is before the first.</p>}
          <label className="ev-all">All day<span className="switch"><input type="checkbox" checked={f.allDay} onChange={e => set({ allDay: e.target.checked })} /><span className="track" /></span></label>
          {!f.allDay && (
            <div className="ev-row">
              <label className="field"><span className="label">Starts</span><input className="input" type="time" value={f.start} onChange={e => set({ start: e.target.value })} /></label>
              <label className="field"><span className="label">Ends</span><input className="input" type="time" value={f.end} onChange={e => set({ end: e.target.value })} /></label>
            </div>
          )}
          <label className="field"><span className="label">Where</span><input className="input" value={where} onChange={e => setWhere(e.target.value)} placeholder="Add a place" /></label>
          {(!event.seriesId || series) && (!from ? <p className="small muted">Checking how it repeats…</p> : (
            <>
              <p className="wl-label">Repeat</p>
              {before === 'other' && picked === undefined && <p className="small muted">It repeats in a way set up in Google Calendar. Choosing one here replaces that.</p>}
              <RepeatPicker value={rule} unset={before === 'other' && picked === undefined} onChange={setPicked} date={from} />
              {series && repeats && !picked && <p className="small muted">No more after this one, {fmtLong(new Date(event.allDay ? fromKey(was.day) : event.start))}. It and the earlier ones stay.</p>}
            </>
          ))}
        </div>
      )}
    </Dialog>,
    document.body,
  );
}
