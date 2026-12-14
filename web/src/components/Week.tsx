import { useRef } from 'react';
import type { CalEvent, Person } from '../lib/types';
import { Avatar } from './People';
import type { DayWx } from '../lib/weather';
import { icon } from '../lib/weather';
import { DOW, addDays, dateKey, fmtShort, fmtTime, sameDay } from '../lib/dates';

interface Props {
  weekStart: Date; today: Date; selected: Date; byDay: Map<string, CalEvent[]>; days: Record<string, DayWx>;
  people: Person[]; hasCalendar: boolean; onPick: (d: Date) => void; onBack: () => void; onShift: (weeks: number) => void; onSetup: () => void;
}

export function Week({ weekStart, today, selected, byDay, days, people, hasCalendar, onPick, onBack, onShift, onSetup }: Props) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const list = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const current = sameDay(weekStart, addDays(today, -today.getDay()));
  const total = list.reduce((n, d) => n + (byDay.get(dateKey(d))?.length ?? 0), 0);
  return (
    <section className="card wl-w" style={{ '--cs': 9, '--rs': 5 } as React.CSSProperties} aria-label="Week">
      <div className="wl-h">
        <div>
          <h2 className="h3">{current ? 'This week' : `${fmtShort(list[0])} to ${fmtShort(list[6])}`}</h2>
          <p className="small muted">{current ? `${fmtShort(list[0])} to ${fmtShort(list[6])}` : `${list[0].getFullYear()}`}</p>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {!current && <button className="btn secondary sm" type="button" onClick={onBack}><i className="ri-arrow-go-back-line" aria-hidden="true" />Back to this week</button>}
          <button className="icon-btn" type="button" aria-label="Previous week" onClick={() => onShift(-1)}><i className="ri-arrow-left-s-line" aria-hidden="true" /></button>
          <button className="icon-btn" type="button" aria-label="Next week" onClick={() => onShift(1)}><i className="ri-arrow-right-s-line" aria-hidden="true" /></button>
        </div>
      </div>
      <div className="wl-week"
        onPointerDown={e => { start.current = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null; }}
        onPointerUp={e => {
          const s = start.current; start.current = null; if (!s) return;
          const dx = e.clientX - s.x, dy = e.clientY - s.y;
          if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 2) onShift(dx < 0 ? 1 : -1);
        }}>
        {list.map(d => {
          const evs = byDay.get(dateKey(d)) ?? [], wx = days[dateKey(d)], isToday = sameDay(d, today), isSel = sameDay(d, selected) && !isToday;
          return (
            <div key={dateKey(d)} className={`wl-col${isToday ? ' today' : ''}${isSel ? ' sel' : ''}`}>
              <button type="button" className="wl-col-h" onClick={() => onPick(d)} aria-label={`Show ${d.toDateString()}`}>
                <span className="eyebrow">{DOW[d.getDay()]}{isToday ? ' · today' : ''}</span>
                <b>{d.getDate()}</b>
                {wx ? (
                  <>
                    <div className="wl-col-wx"><i className={icon(wx.code)} aria-hidden="true" /><div><b>{wx.hi}&deg;</b><span>{wx.lo}&deg; low</span></div></div>
                    <span className={`wl-rain${wx.pop ? '' : ' dry'}`}>{wx.pop ? `${wx.pop}% rain` : 'Dry'}</span>
                  </>
                ) : <span className="wl-rain dry">No forecast yet</span>}
              </button>
              <div className="wl-col-b">
                {evs.map(e => (
                  <div className="wl-ce" key={e.id}>
                    <small>{e.allDay ? 'All day' : fmtTime(new Date(e.start))}</small>
                    <b>{e.title}</b>
                    {e.personId && <Avatar person={people.find(p => p.id === e.personId)} size={22} className="wl-ce-av" />}
                  </div>
                ))}
                {!evs.length && <div className="wl-none">{hasCalendar ? 'Nothing planned' : ''}</div>}
              </div>
            </div>
          );
        })}
      </div>
      {!hasCalendar && total === 0 && (
        <div className="wl-connect"><span>Your calendar is not connected yet.</span><button className="btn secondary sm" type="button" onClick={onSetup}><i className="ri-google-fill" aria-hidden="true" />Connect Google Calendar</button></div>
      )}
    </section>
  );
}
