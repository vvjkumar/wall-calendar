import type { CalEvent } from '../lib/types';
import type { DayWx } from '../lib/weather';
import { icon } from '../lib/weather';
import { DOW, addDays, dateKey, fmtShort, fmtTime, sameDay } from '../lib/dates';

interface Props {
  weekStart: Date; today: Date; selected: Date; byDay: Map<string, CalEvent[]>; days: Record<string, DayWx>;
  hasCalendar: boolean; onPick: (d: Date) => void; onBack: () => void; onSetup: () => void;
}

export function Week({ weekStart, today, selected, byDay, days, hasCalendar, onPick, onBack, onSetup }: Props) {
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
        {!current && <button className="btn secondary sm" type="button" onClick={onBack}><i className="ri-arrow-go-back-line" aria-hidden="true" />Back to this week</button>}
      </div>
      <div className="wl-week">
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
