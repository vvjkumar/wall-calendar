// Google sign-in (identity) and Calendar (read, add, change and delete events), over plain fetch. Several Google accounts can be connected.
import { query, ready } from './db.js';
import { decrypt, encrypt, uid } from './secure.js';
import { fromRRule, repeatFrom, toRRule } from '../web/src/lib/repeat.js';
import type { Repeat } from '../web/src/lib/types.js';

const PORT = Number(process.env.PORT || 3000);
export const configured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const baseUrl = () => (process.env.BASE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : `http://localhost:${PORT}`)).replace(/\/$/, '');
const redirectUri = () => `${baseUrl()}/auth/google/callback`;
const CAL = () => process.env.GOOGLE_CAL_BASE || 'https://www.googleapis.com/calendar/v3'; // overridden only in tests
export const WRITE_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

export function authUrl(state: string, mode: 'login' | 'calendar') {
  const scope = mode === 'calendar' ? 'openid email profile https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events' : 'openid email profile';
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: 'code', scope, state,
    ...(mode === 'calendar' ? { access_type: 'offline', prompt: 'consent select_account' } : { prompt: 'select_account' }),
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function tokenRequest(body: Record<string, string>) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...body }),
  });
  const j = (await r.json()) as Record<string, any>;
  if (!r.ok) throw Object.assign(new Error(j.error_description || j.error || 'token request failed'), { code: j.error });
  return j;
}

export interface Identity { email: string; name?: string; refreshToken?: string; accessToken: string; expiresIn: number; scope: string }
export async function exchange(code: string): Promise<Identity> {
  const j = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri() });
  const claims = JSON.parse(Buffer.from(String(j.id_token).split('.')[1], 'base64url').toString());
  return { email: String(claims.email).toLowerCase(), name: claims.name, refreshToken: j.refresh_token, accessToken: j.access_token, expiresIn: j.expires_in, scope: String(j.scope || '') };
}

/* ───────── Connected Google accounts ───────── */
const tokenCache = new Map<string, { token: string; until: number }>();

export async function saveAccount(email: string, refreshToken: string, accessToken?: string, expiresIn = 3000, scope = '') {
  await ready;
  const found = await query('select id from google_accounts where email = $1', [email]);
  const id = found[0]?.id ?? uid();
  await query(
    'insert into google_accounts (id, email, refresh_enc, can_write) values ($1, $2, $3, $4) on conflict (email) do update set refresh_enc = excluded.refresh_enc, can_write = excluded.can_write',
    [id, email, encrypt(refreshToken), scope.split(' ').includes(WRITE_SCOPE) || scope.split(' ').includes('https://www.googleapis.com/auth/calendar')],
  );
  if (accessToken) tokenCache.set(id, { token: accessToken, until: Date.now() + (expiresIn - 60) * 1000 });
  return id as string;
}

async function accessToken(accountId: string): Promise<string> {
  const hit = tokenCache.get(accountId); if (hit && hit.until > Date.now()) return hit.token;
  const r = await query('select refresh_enc from google_accounts where id = $1', [accountId]);
  if (!r.length) throw new Error('account not found');
  try {
    const j = await tokenRequest({ refresh_token: decrypt(r[0].refresh_enc), grant_type: 'refresh_token' });
    tokenCache.set(accountId, { token: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 });
    return j.access_token;
  } catch (e: any) {
    if (e.code === 'invalid_grant') await query('delete from google_accounts where id = $1', [accountId]); // revoked on Google's side
    throw e;
  }
}

async function api(accountId: string, url: string, send?: unknown, method = send ? 'POST' : 'GET') {
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${await accessToken(accountId)}`, ...(send ? { 'Content-Type': 'application/json' } : {}) }, body: send ? JSON.stringify(send) : undefined });
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as any;
    const reason = e?.error?.errors?.[0]?.reason || e?.error?.status || '';
    const msg = String(e?.error?.message || '').replace(/<[^>]+>/g, '').slice(0, 220);
    const hint = reason === 'accessNotConfigured' || /has not been used|disabled/i.test(msg) ? ' Enable the Google Calendar API in your Google Cloud project (APIs & Services, Library).'
      : /insufficient|scope/i.test(reason + msg) ? ' Sign in again and tick the calendar permission on Google\u2019s consent screen.' : '';
    throw new Error(`Google Calendar ${r.status}: ${msg || reason}.${hint}`);
  }
  return (r.status === 204 ? {} : await r.json()) as any; // a delete answers with nothing
}

/** Re-reads an account's calendar list: adds new calendars (off by default, except the main one), keeps choices for known ones. */
export async function syncCalendars(accountId: string) {
  const j = await api(accountId, `${CAL()}/users/me/calendarList?minAccessRole=reader`);
  const seen: string[] = [];
  for (const c of j.items || []) {
    const id = `${accountId}:${c.id}`; seen.push(id);
    await query(
      `insert into calendars (id, account_id, gcal_id, name, color, enabled, role) values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (id) do update set name = excluded.name, color = excluded.color, role = excluded.role`,
      [id, accountId, c.id, c.summaryOverride || c.summary, c.backgroundColor ?? null, !!c.primary, c.accessRole ?? null],
    );
  }
  if (seen.length) await query('delete from calendars where account_id = $1 and not (id = any($2::text[]))', [accountId, seen]);
}

export interface CalEvent { id: string; calendarId: string; personId: string | null; title: string; start: string; end: string; allDay: boolean; location?: string; eventId?: string; seriesId?: string }

export async function listEvents(from: string, to: string): Promise<CalEvent[]> {
  const cals = await query('select id, account_id, gcal_id, person_id from calendars where enabled');
  const out: CalEvent[] = [];
  await Promise.all(cals.map(async c => {
    const q = new URLSearchParams({ timeMin: from, timeMax: to, singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
    try {
      const j = await api(c.account_id, `${CAL()}/calendars/${encodeURIComponent(c.gcal_id)}/events?${q}`);
      for (const e of j.items || []) {
        if (e.status === 'cancelled' || !e.start) continue;
        out.push({
          id: `${c.id}:${e.id}`, calendarId: c.id, personId: c.person_id ?? null, title: e.summary || '(No title)',
          start: e.start.dateTime || e.start.date, end: (e.end && (e.end.dateTime || e.end.date)) || e.start.dateTime || e.start.date,
          allDay: !!e.start.date, location: e.location, eventId: e.id, seriesId: e.recurringEventId,
        });
      }
    } catch (e) { console.error(`calendar ${c.id}:`, (e as Error).message); } // one broken calendar never blanks the week
  }));
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

export interface When { date: string; endDate: string; allDay: boolean; start?: string; end?: string; tz: string }
export interface NewEvent extends When { title: string; location?: string; repeat?: Repeat }
const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
const plusDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Google's start and end for a form's days and times. */
function span(e: When) {
  if (e.allDay) return { start: { date: e.date }, end: { date: plusDays(e.endDate, 1) } };
  if (!e.start || !hhmm.test(e.start)) throw Object.assign(new Error('Choose a start time.'), { status: 400 });
  let end = e.end && hhmm.test(e.end) ? e.end : '';
  if (!end || (e.endDate === e.date && end <= e.start)) { const [h, m] = e.start.split(':').map(Number); end = h >= 23 ? '23:59' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  return { start: { dateTime: `${e.date}T${e.start}:00`, timeZone: e.tz }, end: { dateTime: `${e.endDate}T${end}:00`, timeZone: e.tz } };
}

/** A calendar Homeboard may change, with where to send the change. */
async function writable(calendarId: string) {
  const c = (await query('select c.gcal_id, c.account_id, c.role, a.can_write from calendars c join google_accounts a on a.id = c.account_id where c.id = $1', [calendarId]))[0];
  if (!c) throw Object.assign(new Error('That calendar is not connected.'), { status: 404 });
  if (!c.can_write || !['owner', 'writer'].includes(c.role)) throw Object.assign(new Error('Homeboard can only read that calendar. Reconnect Google in Setup and allow adding events.'), { status: 403 });
  return { account: c.account_id as string, events: `${CAL()}/calendars/${encodeURIComponent(c.gcal_id)}/events` };
}

/** Adds an event to one of the connected calendars. */
export async function createEvent(calendarId: string, e: NewEvent) {
  const c = await writable(calendarId);
  const body: Record<string, unknown> = { summary: e.title, ...span(e) };
  if (e.location) body.location = e.location;
  if (e.repeat) body.recurrence = [toRRule(e.repeat)];
  const made = await api(c.account, c.events, body);
  return { id: made.id as string };
}

/** `repeat`: null stops it repeating. `instance`: the event of a series that was opened. `tz`: where the person is. */
export interface EventChange { title?: string; location?: string; when?: When; repeat?: Repeat | null; instance?: string; tz?: string }

const dayOf = (at: { date?: string; dateTime?: string }, tz: string) => at.date || new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at.dateTime!));
/** A time as a rule's UNTIL writes it. */
const stamp = (at: { date?: string; dateTime?: string }, allDay: boolean) => {
  if (allDay) return (at.date || at.dateTime!).slice(0, 10).replace(/-/g, '');
  return at.dateTime ? new Date(at.dateTime).toISOString().replace(/[-:]|\.\d{3}/g, '') : `${at.date!.replace(/-/g, '')}T235959Z`;
};
const withoutEnd = (rule: string) => rule.replace(/;(UNTIL|COUNT)=[^;]*/g, '');
const endOf = (rule: string) => /;(UNTIL|COUNT)=[^;]*/.exec(rule)?.[0] ?? '';

/** How a series repeats, and the date it counts from. */
export async function eventRepeat(calendarId: string, eventId: string, tz: string) {
  const c = await writable(calendarId), first = await api(c.account, `${c.events}/${encodeURIComponent(eventId)}`);
  const date = dayOf(first.start, first.start.timeZone || tz);
  return { date, repeat: first.recurrence ? fromRRule(first.recurrence, date) : null };
}
/** Changes an event in Google Calendar; only what is given is touched. For a whole series the dates stay as they are: times and length apply to every one. */
export async function updateEvent(calendarId: string, eventId: string, e: EventChange, series: boolean) {
  const c = await writable(calendarId), url = `${c.events}/${encodeURIComponent(eventId)}`;
  const body: Record<string, unknown> = {};
  if (e.title !== undefined) body.summary = e.title;
  if (e.location !== undefined) body.location = e.location;
  const now = e.repeat !== undefined || (e.when && series) ? await api(c.account, url) : null;
  if (e.repeat !== undefined && !series && now.recurringEventId) throw Object.assign(new Error('Choose "All events" to change how it repeats.'), { status: 400 });
  if (e.when) {
    let w = e.when;
    if (series) {
      const date = dayOf(now.start, w.tz);
      w = { ...w, date, endDate: plusDays(date, Math.round((Date.parse(w.endDate) - Date.parse(w.date)) / 864e5)) };
    }
    const s = span(w); // a patch merges, so the other kind of start and end has to be cleared
    const clear = w.allDay ? { dateTime: null, timeZone: null } : { date: null };
    body.start = { ...clear, ...s.start }; body.end = { ...clear, ...s.end };
  }
  if (e.repeat !== undefined) {
    const lines: string[] = now.recurrence ?? [], old = lines.find(l => l.startsWith('RRULE:')), others = lines.filter(l => !l.startsWith('RRULE:'));
    const opened = e.instance ? await api(c.account, `${c.events}/${encodeURIComponent(e.instance)}`) : null;
    const at = opened?.originalStartTime ?? opened?.start, allDay = e.when?.allDay ?? !!now.start.date;
    if (e.repeat) {
      const date = !series && e.when ? e.when.date : dayOf(now.start, now.start.timeZone || e.tz!);
      let end = old ? endOf(old) : '';
      const until = /UNTIL=(\w+)/.exec(end)?.[1];
      if (until && at && until <= stamp(at, allDay)) end = ''; // it had stopped here: start it again
      body.recurrence = [toRRule(repeatFrom(e.repeat, date)) + end, ...others];
      if (!e.when && now.start.dateTime) { // Google wants a time zone on anything that repeats
        const zoned = (t: { dateTime?: string; timeZone?: string }) => ({ dateTime: t.dateTime, timeZone: t.timeZone || e.tz });
        body.start = zoned(now.start); body.end = zoned(now.end);
      }
    } else if (series && old && at) body.recurrence = [`${withoutEnd(old)};UNTIL=${stamp(at, allDay)}`, ...others]; // this one and those before it stay
  }
  await api(c.account, url, body, 'PATCH');
}

export async function deleteEvent(calendarId: string, eventId: string) {
  const c = await writable(calendarId);
  await api(c.account, `${c.events}/${encodeURIComponent(eventId)}`, undefined, 'DELETE');
}
