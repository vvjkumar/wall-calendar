import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { addDays, dateKey, fromKey, MONTHS } from '../lib/dates';
import { groupByDay, timeOn } from '../lib/events';
import { icon, type DayWx } from '../lib/weather';
import { useEvents } from '../hooks';
import { useData } from '../data';
import { Avatar } from './People';
import { EventDialog } from './EventDialog';
import type { CalEvent } from '../lib/types';

export interface Jump { date: Date; n: number }
interface Props { today: Date; jump: Jump; onVisible: (d: Date) => void; days: Record<string, DayWx>; version: string; hasCalendar: boolean; onSetup: () => void }

const CHUNK = 30, MAX = 400;

/** Everything coming up, one day after another, with no end. Days with nothing on are left out. A tap in the calendar jumps here. */
export function Agenda({ today, jump, onVisible, days, version, hasCalendar, onSetup }: Props) {
  const { people } = useData();
  const [horizon, setHorizon] = useState(45);
  const [pins, setPins] = useState<string[]>([]);
  const [away, setAway] = useState(false);
  const [open, setOpen] = useState<CalEvent | null>(null);
  const scroller = useRef<HTMLDivElement>(null), end = useRef<HTMLDivElement>(null);
  const follow = useRef(false), lock = useRef(0), last = useRef(''), raf = useRef(0), target = useRef('');

  const events = useEvents(today, addDays(today, horizon + 1), version);
  const byDay = useMemo(() => groupByDay(events), [events]);
  const rows = useMemo(() => {
    const out: { d: Date; k: string }[] = [];
    for (let i = 0; i <= horizon; i++) { const d = addDays(today, i), k = dateKey(d); if (i === 0 || byDay.has(k) || pins.includes(k)) out.push({ d, k }); }
    return out;
  }, [today, horizon, byDay, pins]);

  /* A tap in the calendar: make sure that day is loaded and listed, then scroll to it and stay put while the data settles */
  useEffect(() => {
    if (!jump.n) return;
    const k = dateKey(jump.date), diff = Math.round((+jump.date - +today) / 864e5);
    target.current = k; follow.current = true; lock.current = Date.now() + 900; last.current = k;
    setHorizon(h => Math.min(MAX, Math.max(h, diff + CHUNK)));
    setPins(p => (p.includes(k) ? p : [...p, k]));
  }, [jump.n]);
  useLayoutEffect(() => {
    const sc = scroller.current; if (!sc || !follow.current) return;
    const el = sc.querySelector<HTMLElement>(`[data-day="${target.current}"]`); if (!el) return;
    if (Math.abs(el.offsetTop - sc.scrollTop) > 3) sc.scrollTo({ top: el.offsetTop, behavior: Date.now() < lock.current ? 'smooth' : 'auto' });
  }, [jump.n, rows]);

  /* More days as the end comes into view */
  useEffect(() => {
    const sc = scroller.current, tail = end.current; if (!sc || !tail) return;
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) setHorizon(h => Math.min(MAX, h + CHUNK)); }, { root: sc, rootMargin: '600px' });
    io.observe(tail); return () => io.disconnect();
  }, [horizon]);

  /* The calendar follows the list: whichever day is at the top is the one that is highlighted */
  const onScroll = () => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const sc = scroller.current; if (!sc) return;
      setAway(sc.scrollTop > 40);
      if (Date.now() < lock.current) return;
      for (const s of sc.querySelectorAll<HTMLElement>('[data-day]')) {
        if (s.offsetTop + s.offsetHeight > sc.scrollTop + 8) { const k = s.dataset.day!; if (k !== last.current) { last.current = k; onVisible(fromKey(k)); } break; }
      }
    });
  };
  const release = () => { follow.current = false; };
  const todayKey = dateKey(today), tomorrow = dateKey(addDays(today, 1));
  const label = (k: string, d: Date) => (k === todayKey ? 'Today' : k === tomorrow ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long' }));

  return (
    <section className="card wl-card wl-agenda" aria-label="Coming up">
      <div className="wl-h">
        <h2 className="h3">Coming up</h2>
        {away && <button className="btn secondary sm" type="button" onClick={() => { release(); scroller.current?.scrollTo({ top: 0, behavior: 'smooth' }); }}><i className="ri-arrow-go-back-line" aria-hidden="true" />Today</button>}
      </div>
      <div className="wl-ag" ref={scroller} onScroll={onScroll} onPointerDown={release} onWheel={release} onTouchStart={release}>
        {!hasCalendar && !events.length && (
          <div className="wl-connect"><span>Your calendar is not connected yet.</span><button className="btn secondary sm" type="button" onClick={onSetup}><i className="ri-google-fill" aria-hidden="true" />Connect Google Calendar</button></div>
        )}
        {rows.map(({ d, k }, i) => {
          const evs = byDay.get(k) ?? [], wx = days[k], newMonth = i > 0 && rows[i - 1].d.getMonth() !== d.getMonth();
          return (
            <div key={k}>
              {newMonth && <h3 className="wl-ag-month">{MONTHS[d.getMonth()]} {d.getFullYear()}</h3>}
              <section className={`wl-ag-day${k === todayKey ? ' today' : ''}`} data-day={k}>
                <div className="wl-ag-date">
                  <small>{label(k, d)}</small><b>{d.getDate()}</b>
                  {wx && <span className="wl-ag-wx"><i className={icon(wx.code)} aria-hidden="true" />{wx.hi}&deg;<em>{wx.lo}&deg;</em></span>}
                </div>
                <div className="wl-ag-evs">
                  {evs.map(e => (
                    <button className="wl-ag-ev" type="button" key={e.id + k} onClick={() => setOpen(e)}>
                      <small>{timeOn(e, k)}</small>
                      <b>{e.title}</b>
                      {e.personId && <Avatar person={people.find(p => p.id === e.personId)} size={22} />}
                    </button>
                  ))}
                  {!evs.length && <div className="wl-none">Nothing planned</div>}
                </div>
              </section>
            </div>
          );
        })}
        <div ref={end} className="wl-ag-end">{horizon >= MAX ? 'That is as far ahead as the wall looks.' : 'Loading more…'}</div>
      </div>
      {open && <EventDialog event={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
