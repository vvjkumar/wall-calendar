// Google sign-in (identity) and Calendar (read only), over plain fetch. Several Google accounts can be connected.
import { query, ready } from './db.js';
import { decrypt, encrypt, uid } from './secure.js';

const PORT = Number(process.env.PORT || 3000);
export const configured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const baseUrl = () => (process.env.BASE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : `http://localhost:${PORT}`)).replace(/\/$/, '');
const redirectUri = () => `${baseUrl()}/auth/google/callback`;

export function authUrl(state: string, mode: 'login' | 'calendar') {
  const scope = mode === 'calendar' ? 'openid email profile https://www.googleapis.com/auth/calendar.readonly' : 'openid email profile';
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

export interface Identity { email: string; name?: string; refreshToken?: string; accessToken: string; expiresIn: number }
export async function exchange(code: string): Promise<Identity> {
  const j = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri() });
  const claims = JSON.parse(Buffer.from(String(j.id_token).split('.')[1], 'base64url').toString());
  return { email: String(claims.email).toLowerCase(), name: claims.name, refreshToken: j.refresh_token, accessToken: j.access_token, expiresIn: j.expires_in };
}

/* ───────── Connected Google accounts ───────── */
const tokenCache = new Map<string, { token: string; until: number }>();

export async function saveAccount(email: string, refreshToken: string, accessToken?: string, expiresIn = 3000) {
  await ready;
  const found = await query('select id from google_accounts where email = $1', [email]);
  const id = found[0]?.id ?? uid();
  await query(
    'insert into google_accounts (id, email, refresh_enc) values ($1, $2, $3) on conflict (email) do update set refresh_enc = excluded.refresh_enc',
    [id, email, encrypt(refreshToken)],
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

async function api(accountId: string, url: string) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${await accessToken(accountId)}` } });
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as any;
    const reason = e?.error?.errors?.[0]?.reason || e?.error?.status || '';
    const msg = String(e?.error?.message || '').replace(/<[^>]+>/g, '').slice(0, 220);
    const hint = reason === 'accessNotConfigured' || /has not been used|disabled/i.test(msg) ? ' Enable the Google Calendar API in your Google Cloud project (APIs & Services, Library).'
      : /insufficient|scope/i.test(reason + msg) ? ' Sign in again and tick the calendar permission on Google\u2019s consent screen.' : '';
    throw new Error(`Google Calendar ${r.status}: ${msg || reason}.${hint}`);
  }
  return (await r.json()) as any;
}

/** Re-reads an account's calendar list: adds new calendars (off by default, except the main one), keeps choices for known ones. */
export async function syncCalendars(accountId: string) {
  const j = await api(accountId, 'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader');
  const seen: string[] = [];
  for (const c of j.items || []) {
    const id = `${accountId}:${c.id}`; seen.push(id);
    await query(
      `insert into calendars (id, account_id, gcal_id, name, color, enabled) values ($1, $2, $3, $4, $5, $6)
       on conflict (id) do update set name = excluded.name, color = excluded.color`,
      [id, accountId, c.id, c.summaryOverride || c.summary, c.backgroundColor ?? null, !!c.primary],
    );
  }
  if (seen.length) await query('delete from calendars where account_id = $1 and not (id = any($2::text[]))', [accountId, seen]);
}

export interface CalEvent { id: string; calendarId: string; personId: string | null; title: string; start: string; end: string; allDay: boolean; location?: string }

export async function listEvents(from: string, to: string): Promise<CalEvent[]> {
  const cals = await query('select id, account_id, gcal_id, person_id from calendars where enabled');
  const out: CalEvent[] = [];
  await Promise.all(cals.map(async c => {
    const q = new URLSearchParams({ timeMin: from, timeMax: to, singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
    try {
      const j = await api(c.account_id, `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(c.gcal_id)}/events?${q}`);
      for (const e of j.items || []) {
        if (e.status === 'cancelled' || !e.start) continue;
        out.push({
          id: `${c.id}:${e.id}`, calendarId: c.id, personId: c.person_id ?? null, title: e.summary || '(No title)',
          start: e.start.dateTime || e.start.date, end: (e.end && (e.end.dateTime || e.end.date)) || e.start.dateTime || e.start.date,
          allDay: !!e.start.date, location: e.location,
        });
      }
    } catch (e) { console.error(`calendar ${c.id}:`, (e as Error).message); } // one broken calendar never blanks the week
  }));
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
