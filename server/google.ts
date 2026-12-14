// Google sign-in and Calendar (read only), over plain fetch. Tokens never leave the server.
import { store, save } from './store.js';

const SCOPE = 'openid email https://www.googleapis.com/auth/calendar.readonly';
const PORT = Number(process.env.PORT || 3000);

export const configured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
const redirectUri = () => `${process.env.BASE_URL || `http://localhost:${PORT}`}/auth/google/callback`;

export function authUrl(state: string) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: 'code', scope: SCOPE,
    access_type: 'offline', prompt: 'consent', state,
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

export async function handleCallback(code: string) {
  const j = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri() });
  let email: string | undefined;
  try { email = JSON.parse(Buffer.from(String(j.id_token).split('.')[1], 'base64url').toString()).email; } catch { /* optional */ }
  if (!j.refresh_token) throw new Error('Google did not return a refresh token. Remove the app at myaccount.google.com/permissions and try again.');
  store.google = { refreshToken: j.refresh_token, email, accessToken: j.access_token, expiresAt: Date.now() + (j.expires_in - 60) * 1000 };
  save();
}

export function disconnect() { delete store.google; save(); }

async function accessToken(): Promise<string> {
  const g = store.google; if (!g) throw new Error('not connected');
  if (g.accessToken && g.expiresAt && g.expiresAt > Date.now()) return g.accessToken;
  try {
    const j = await tokenRequest({ refresh_token: g.refreshToken, grant_type: 'refresh_token' });
    g.accessToken = j.access_token; g.expiresAt = Date.now() + (j.expires_in - 60) * 1000; save();
    return g.accessToken!;
  } catch (e: any) {
    if (e.code === 'invalid_grant') disconnect(); // revoked on Google's side: ask to sign in again
    throw e;
  }
}

async function api(url: string) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${await accessToken()}` } });
  if (!r.ok) throw new Error(`Google Calendar ${r.status}`);
  return (await r.json()) as any;
}

export interface CalendarInfo { id: string; name: string; primary: boolean; color?: string }
export async function listCalendars(): Promise<CalendarInfo[]> {
  const j = await api('https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader');
  return (j.items || []).map((c: any) => ({ id: c.id, name: c.summaryOverride || c.summary, primary: !!c.primary, color: c.backgroundColor }));
}

export interface CalEvent { id: string; calendarId: string; title: string; start: string; end: string; allDay: boolean; location?: string }
export async function listEvents(calendarIds: string[], from: string, to: string): Promise<CalEvent[]> {
  const out: CalEvent[] = [];
  await Promise.all(calendarIds.map(async id => {
    const q = new URLSearchParams({ timeMin: from, timeMax: to, singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
    const j = await api(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events?${q}`);
    for (const e of j.items || []) {
      if (e.status === 'cancelled' || !e.start) continue;
      out.push({
        id: `${id}:${e.id}`, calendarId: id, title: e.summary || '(No title)', start: e.start.dateTime || e.start.date,
        end: (e.end && (e.end.dateTime || e.end.date)) || e.start.dateTime || e.start.date, allDay: !!e.start.date, location: e.location,
      });
    }
  }));
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
