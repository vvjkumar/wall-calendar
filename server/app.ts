// The Homeboard API. Runs as one Express app: locally (server/index.ts) or as a single Vercel Function (api/index.ts).
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import { query, ready, tx, getSetting, setSetting } from './db.js';
import { randomCode, randomToken, sign, uid, verify, type Session } from './secure.js';
import * as google from './google.js';
import * as cars from './cars.js';
import * as energy from './energy.js';
import * as plaid from './plaid.js';
import { money } from './money.js';
import { demoEvents, demoCars, demoEnergy, demoMoney, seedDemo } from './demo.js';
import { endOfWeek, fallsOn, FREQS, monthDayOf, nextAfter, onMonthDay, onWeekdays, repeatFrom, skips, weekdayOf } from '../web/src/lib/repeat.js';
import type { Repeat } from '../web/src/lib/types.js';
import { cleanLayout } from '../web/src/lib/widgets.js';

const DEMO = process.env.DEMO === '1';
const COOKIE = 'hb_session', STATE = 'hb_state';
const TAGS = ['today', 'week', 'backlog'];

declare module 'express-serve-static-core' { interface Request { auth?: Session } }

const text = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);
const wrap = (fn: (req: Request, res: Response, next: NextFunction) => unknown) => (req: Request, res: Response, next: NextFunction) => Promise.resolve(fn(req, res, next)).catch(next);
const secureCookies = () => google.baseUrl().startsWith('https');
const cookie = (req: Request, name: string) => (req.headers.cookie || '').split(/;\s*/).map(c => c.split('=')).find(([k]) => k === name)?.[1];
const setCookie = (res: Response, name: string, value: string, seconds: number) =>
  res.append('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secureCookies() ? '; Secure' : ''}`);
const clearCookie = (res: Response, name: string) => res.append('Set-Cookie', `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);

async function allowed(email: string) {
  const env = (process.env.ALLOWED_EMAILS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
  if (env.includes(email)) return true;
  return (await query('select 1 from people where lower(email) = $1 limit 1', [email])).length > 0; // anyone added to the family with an email
}

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '400kb' }));
app.use(wrap(async (_req, _res, next) => { await ready; if (DEMO) await seedDemo(); next(); }));

/* ───────── Who is asking: a signed-in person, or a paired display ───────── */
app.use(wrap(async (req, _res, next) => {
  if (DEMO) { req.auth = { t: 'u', id: 'demo', email: 'demo@local', name: 'Demo', exp: Infinity }; return next(); }
  const s = verify(cookie(req, COOKIE));
  if (s?.t === 'u' && s.email && (await allowed(s.email))) req.auth = s;
  else if (s?.t === 'd') {
    const r = await query('update devices set last_seen = now() where id = $1 returning id', [s.id]);
    if (r.length) req.auth = s;
  }
  next();
}));
const needAuth: express.RequestHandler = (req, res, next) => (req.auth ? next() : void res.status(401).json({ error: 'sign-in required' }));
const needUser: express.RequestHandler = (req, res, next) => (req.auth?.t === 'u' ? next() : void res.status(403).json({ error: 'sign in with Google to do this' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/me', (req, res) => res.json({
  authenticated: !!req.auth, kind: req.auth?.t === 'd' ? 'display' : req.auth ? 'person' : null, email: req.auth?.email, name: req.auth?.name,
  googleConfigured: google.configured(), demo: DEMO,
}));

/* ───────── Google sign-in ───────── */
app.get('/auth/google', (req, res) => {
  if (!google.configured()) return void res.status(501).send('Google sign-in is not set up yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (see the README).');
  const mode = req.query.mode === 'calendar' ? 'calendar' : 'login';
  if (mode === 'calendar' && req.auth?.t !== 'u') return void res.redirect('/auth/google?mode=login');
  const state = randomToken();
  setCookie(res, STATE, `${state}.${mode}`, 600);
  res.redirect(google.authUrl(state, mode));
});
app.get('/auth/google/callback', wrap(async (req, res) => {
  const { code, state, error } = req.query as Record<string, string>;
  const [want, mode] = (cookie(req, STATE) || '').split('.');
  clearCookie(res, STATE);
  if (error) return void res.redirect('/?google=denied');
  if (!code || !state || state !== want) return void res.status(400).send('Sign-in expired. Close this tab and try again.');
  const id = await google.exchange(code);
  if (mode === 'calendar') {
    if (req.auth?.t !== 'u') return void res.redirect('/');
    if (!id.refreshToken) return void res.status(400).send('Google did not return calendar access. Remove Homeboard at myaccount.google.com/permissions and try again.');
    const accountId = await google.saveAccount(id.email, id.refreshToken, id.accessToken, id.expiresIn, id.scope);
    await google.syncCalendars(accountId);
    return void res.redirect('/setup?calendars=connected');
  }
  if (!(await allowed(id.email))) return void res.status(403).send(`${id.email} is not on this household's list. Ask the owner to add you.`);
  setCookie(res, COOKIE, sign({ t: 'u', id: id.email, email: id.email, name: id.name }, 90), 90 * 86400);
  res.redirect('/');
}));
app.post('/auth/logout', (_req, res) => { clearCookie(res, COOKIE); res.json({ ok: true }); });

/* ───────── Pairing a display (the wall tablet cannot sign in to Google inside an app) ───────── */
app.post('/api/pair/start', wrap(async (_req, res) => {
  await query('delete from pairings where expires_at < now()');
  let code = randomCode();
  while ((await query('select 1 from pairings where code = $1', [code])).length) code = randomCode();
  const secret = randomToken();
  await query("insert into pairings (code, secret, expires_at) values ($1, $2, now() + interval '10 minutes')", [code, secret]);
  res.json({ code, secret, expiresIn: 600 });
}));
app.get('/api/pair/poll', wrap(async (req, res) => {
  const code = text(req.query.code, 12), secret = text(req.query.secret, 80);
  const r = await query('select * from pairings where code = $1 and expires_at > now()', [code]);
  const a = Buffer.from(String(r[0]?.secret ?? '')), b = Buffer.from(secret);
  if (!r.length || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return void res.json({ status: 'expired' });
  if (!r[0].approved) return void res.json({ status: 'pending' });
  const id = uid();
  await query('insert into devices (id, name, last_seen) values ($1, $2, now())', [id, r[0].name || 'Wall display']);
  await query('delete from pairings where code = $1', [code]);
  setCookie(res, COOKIE, sign({ t: 'd', id, name: r[0].name }, 365), 365 * 86400);
  res.json({ status: 'approved' });
}));
app.post('/api/pair/approve', needUser, wrap(async (req, res) => {
  const r = await query('update pairings set approved = true, name = $2 where code = $1 and expires_at > now() returning code', [text(req.body.code, 12), text(req.body.name, 60) || 'Wall display']);
  if (!r.length) return void res.status(404).json({ error: 'That code is not valid. It may have expired.' });
  res.json({ ok: true });
}));
app.get('/api/devices', needUser, wrap(async (_req, res) => res.json(await query('select id, name, created_at, last_seen from devices order by created_at'))));
app.delete('/api/devices/:id', needUser, wrap(async (req, res) => { await query('delete from devices where id = $1', [req.params.id]); res.json({ ok: true }); }));

/* The helper beside TeslaMate reports here with its own token, not a sign-in. */
app.post('/api/cars/readings', wrap(async (req, res) => {
  if (!(await cars.tokenOk(req.headers.authorization))) return void res.status(401).json({ error: 'That car token is not valid.' });
  if (!(await cars.store(req.body?.cars))) return void res.status(400).json({ error: 'Those readings do not look right.' });
  res.json({ ok: true });
}));

app.post('/api/energy/readings', wrap(async (req, res) => {
  if (!(await cars.tokenOk(req.headers.authorization))) return void res.status(401).json({ error: 'That token is not valid.' });
  if (!(await energy.store(req.body))) return void res.status(400).json({ error: 'Those readings do not look right.' });
  res.json({ ok: true });
}));

/* Everything below needs a signed-in person or a paired display. */
app.use('/api', needAuth);

/* ───────── State ───────── */
const mapItem = (r: any) => ({ id: r.id, title: r.title ?? r.name, tag: r.tag ?? 'today', done: r.done, doneAt: r.done_at, createdAt: r.created_at, pos: r.pos ?? 0, assignees: r.assignees || [], ...(r.freq ? { repeat: { freq: r.freq, days: r.rdays || [], ...(r.anchor ? { from: r.anchor } : {}) } } : {}) });

/* ───────── Repeating tasks: a routine makes a fresh task each time it falls due ───────── */
const DAYKEY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v: unknown): v is string => typeof v === 'string' && DAYKEY.test(v) && !isNaN(+new Date(`${v}T00:00:00Z`));
function ruleFrom(v: any, today: string): Repeat | null {
  if (!v || !FREQS.includes(v.freq)) return null;
  const freq = v.freq as Repeat['freq'], list: number[] = (Array.isArray(v.days) ? v.days : []).map(Number).filter(Number.isInteger);
  if (freq === 'yearly') return repeatFrom({ freq, days: [] }, isDay(v.from) ? v.from : today);
  const from = skips(freq) ? { from: isDay(v.from) ? v.from : today } : {};
  if (onWeekdays(freq)) { const d = [...new Set(list.filter(n => n >= 0 && n <= 6))].sort((a, b) => a - b); return { freq, days: d.length ? d : [weekdayOf(today)], ...from }; }
  if (onMonthDay(freq)) return { freq, days: [list.find(x => x >= 1 && x <= 31) ?? monthDayOf(today)], ...from };
  return { freq, days: [] };
}
const ruleOf = (r: any): Repeat => ({ freq: r.freq, days: r.days, from: r.anchor ?? undefined });
/**
 * Called whenever the app loads. A task joins This week when its week starts and moves to Today on its day; a daily one appears on the day.
 * One is open at a time: while the last is not done, no other is added. `made` is the date a copy already stands for, so one done early
 * does not come back. The row is locked, so a wall and a phone loading together make one task, not two.
 */
async function spawnRoutines(today: string) {
  const weekEnd = endOfWeek(today);
  const due = await query(`select id from routines r where next_due <= $1 or (next_due <= $2 and freq <> 'daily' and made is distinct from next_due
    and not exists (select 1 from tasks t where t.routine_id = r.id and not t.done))`, [today, weekEnd]);
  for (const { id } of due) await tx(async q => {
    const r = (await q('select * from routines where id = $1 for update', [id]))[0]; if (!r) return;
    const open = (await q('select 1 from tasks where routine_id = $1 and not done limit 1', [id])).length > 0;
    const add = async (tag: string) => {
      const task = uid();
      await q('insert into tasks (id, title, tag, routine_id, created_by) values ($1, $2, $3, $4, $5)', [task, r.title, tag, id, 'repeat']);
      await q('insert into task_people (task_id, person_id) select $1, person_id from routine_people where routine_id = $2', [task, id]);
    };
    let next: string = r.next_due, added = false;
    if (next <= today) {
      if (open) await q("update tasks set tag = 'today' where routine_id = $1 and not done and tag = 'week'", [id]);
      else if (r.made !== next) { await add('today'); added = true; }
      next = nextAfter(ruleOf(r), today);
      await q('update routines set next_due = $2 where id = $1', [id, next]);
    }
    if (!open && !added && r.freq !== 'daily' && next <= weekEnd && r.made !== next) {
      await add('week');
      await q('update routines set made = $2 where id = $1', [id, next]);
    }
  });
}
async function setRoutine(taskId: string, rule: Repeat | null, today: string) {
  const t = (await query('select title, tag, routine_id from tasks where id = $1', [taskId]))[0]; if (!t) return;
  if (!rule) { if (t.routine_id) await query('delete from routines where id = $1', [t.routine_id]); return; }
  const next = nextAfter(rule, today), isToday = fallsOn(rule, today);
  if (t.tag === 'week' && isToday) await query("update tasks set tag = 'today' where id = $1", [taskId]);
  const made = t.tag === 'week' && !isToday && next <= endOfWeek(today) ? next : null; // waiting in This week: it is the one for that day
  if (t.routine_id) { await query('update routines set title = $2, freq = $3, days = $4, next_due = $5, anchor = $6, made = $7 where id = $1', [t.routine_id, t.title, rule.freq, rule.days, next, rule.from ?? null, made]); return; }
  const rid = uid();
  await query('insert into routines (id, title, freq, days, next_due, anchor, made) values ($1, $2, $3, $4, $5, $6, $7)', [rid, t.title, rule.freq, rule.days, next, rule.from ?? null, made]);
  await query('insert into routine_people (routine_id, person_id) select $1, person_id from task_people where task_id = $2', [rid, taskId]);
  await query('update tasks set routine_id = $2 where id = $1', [taskId, rid]);
}
async function syncRoutine(taskId: string) {
  const t = (await query('select title, routine_id from tasks where id = $1', [taskId]))[0]; if (!t?.routine_id) return;
  await query('update routines set title = $2 where id = $1', [t.routine_id, t.title]);
  await query('delete from routine_people where routine_id = $1', [t.routine_id]);
  await query('insert into routine_people (routine_id, person_id) select $1, person_id from task_people where task_id = $2', [t.routine_id, taskId]);
}
async function loadState(today?: string) {
  if (isDay(today)) await spawnRoutines(today);
  const [people, tasks, groceries, calendars, accounts, place, units, layout] = await Promise.all([
    query('select id, name, role, tone, avatar, email from people order by sort, created_at'),
    query(`select t.*, rt.freq, rt.days as rdays, rt.anchor, coalesce(array_agg(tp.person_id) filter (where tp.person_id is not null), '{}') as assignees
           from tasks t left join task_people tp on tp.task_id = t.id left join routines rt on rt.id = t.routine_id
           where not t.done or t.done_at > now() - interval '21 days' group by t.id, rt.id order by t.pos, t.created_at`),
    query(`select g.*, coalesce(array_agg(gp.person_id) filter (where gp.person_id is not null), '{}') as assignees
           from groceries g left join grocery_people gp on gp.grocery_id = g.id
           where not g.done or g.done_at > now() - interval '21 days' group by g.id order by g.created_at`),
    query('select c.id, c.account_id, c.name, c.color, c.person_id, c.enabled, c.role, a.can_write from calendars c join google_accounts a on a.id = c.account_id order by c.name'),
    query('select id, email, can_write from google_accounts order by created_at'),
    getSetting('place', null), getSetting('units', 'f'), getSetting<unknown>('layout', null),
  ]);
  return {
    people: people.map(p => ({ id: p.id, name: p.name, role: p.role, tone: p.tone, avatar: p.avatar, email: p.email })),
    tasks: tasks.map(mapItem), groceries: groceries.map(mapItem),
    calendars: calendars.map(c => ({ id: c.id, accountId: c.account_id, name: c.name, color: c.color, personId: c.person_id, enabled: c.enabled, canAdd: !!c.can_write && ['owner', 'writer'].includes(c.role) })),
    accounts: accounts.map(a => ({ id: a.id, email: a.email, canWrite: !!a.can_write })), settings: { place, units, layout: cleanLayout(layout) }, google: { configured: google.configured() }, demo: DEMO,
  };
}
app.get('/api/state', wrap(async (req, res) => res.json(await loadState(typeof req.query.today === 'string' ? req.query.today : undefined))));

/* ───────── Family ───────── */
const IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const avatar = (v: unknown) => (typeof v === 'string' && v.length < 150_000 && IMG.test(v) ? v : null);
const ONLY_PERSON = 'Only someone signed in with Google can choose who may sign in.'; // an email here is a key to the house, banks included
app.post('/api/people', wrap(async (req, res) => {
  if (req.auth?.t !== 'u' && text(req.body.email)) return void res.status(403).json({ error: ONLY_PERSON });
  const name = text(req.body.name, 60); if (!name) return void res.status(400).json({ error: 'name required' });
  const n = Number((await query('select count(*)::int as n from people'))[0].n);
  const id = uid();
  await query('insert into people (id, name, role, tone, avatar, email, sort) values ($1, $2, $3, $4, $5, $6, $7)',
    [id, name, req.body.role === 'child' ? 'child' : 'adult', n % 6, avatar(req.body.avatar), text(req.body.email, 200).toLowerCase() || null, n]);
  res.json({ id });
}));
app.patch('/api/people/:id', wrap(async (req, res) => {
  if (req.auth?.t !== 'u' && req.body.email !== undefined) return void res.status(403).json({ error: ONLY_PERSON });
  const b = req.body, sets: string[] = [], vals: unknown[] = [req.params.id];
  const add = (col: string, v: unknown) => { vals.push(v); sets.push(`${col} = $${vals.length}`); };
  if (b.name !== undefined && text(b.name, 60)) add('name', text(b.name, 60));
  if (b.role === 'adult' || b.role === 'child') add('role', b.role);
  if (b.avatar !== undefined) add('avatar', avatar(b.avatar));
  if (b.email !== undefined) add('email', text(b.email, 200).toLowerCase() || null);
  if (sets.length) await query(`update people set ${sets.join(', ')} where id = $1`, vals);
  res.json({ ok: true });
}));
app.delete('/api/people/:id', wrap(async (req, res) => { await query('delete from people where id = $1', [req.params.id]); res.json({ ok: true }); }));

/* ───────── Tasks and groceries: the same shape, with one or several people on each ───────── */
function listRoutes(path: string, table: 'tasks' | 'groceries', link: string, fk: string, textCol: 'title' | 'name') {
  const setPeople = async (id: string, ids: unknown) => {
    if (!Array.isArray(ids)) return;
    await query(`delete from ${link} where ${fk} = $1`, [id]);
    if (ids.length) await query(`insert into ${link} (${fk}, person_id) select $1, id from people where id = any($2::text[])`, [id, ids.map(String)]);
  };
  app.post(`/api/${path}`, wrap(async (req, res) => {
    const label = text(req.body[textCol === 'title' ? 'title' : 'name']); if (!label) return void res.status(400).json({ error: `${textCol} required` });
    const id = uid();
    if (table === 'tasks') await query('insert into tasks (id, title, tag, created_by) values ($1, $2, $3, $4)', [id, label, TAGS.includes(req.body.tag) ? req.body.tag : 'today', req.auth?.email ?? null]);
    else await query('insert into groceries (id, name, created_by) values ($1, $2, $3)', [id, label, req.auth?.email ?? null]);
    await setPeople(id, req.body.assignees);
    if (table === 'tasks' && isDay(req.body.today)) { const rule = ruleFrom(req.body.repeat, req.body.today); if (rule) await setRoutine(id, rule, req.body.today); }
    res.json({ id });
  }));
  app.patch(`/api/${path}/:id`, wrap(async (req, res) => {
    const b = req.body, id = req.params.id;
    if (typeof b.done === 'boolean') await query(`update ${table} set done = $2, done_at = $3 where id = $1`, [id, b.done, b.done ? new Date() : null]);
    if (table === 'tasks' && TAGS.includes(b.tag)) await query('update tasks set tag = $2 where id = $1', [id, b.tag]);
    if (table === 'tasks' && typeof b.pos === 'number' && Number.isFinite(b.pos)) await query('update tasks set pos = $2 where id = $1', [id, b.pos]);
    if (b[textCol] !== undefined && text(b[textCol])) await query(`update ${table} set ${textCol} = $2 where id = $1`, [id, text(b[textCol])]);
    await setPeople(id, b.assignees);
    if (table === 'tasks') {
      if (b.repeat !== undefined && isDay(b.today)) await setRoutine(id, ruleFrom(b.repeat, b.today), b.today);
      else if (b.title !== undefined || b.assignees !== undefined) await syncRoutine(id);
    }
    res.json({ ok: true });
  }));
  app.delete(`/api/${path}`, wrap(async (req, res) => { if (req.query.done === '1') await query(`delete from ${table} where done`); res.json({ ok: true }); }));
  app.delete(`/api/${path}/:id`, wrap(async (req, res) => {
    // Deleting a repeating task lets the rest of this week go too, or the next one would take its place at once
    if (table === 'tasks' && isDay(req.query.today)) await query('update routines set made = next_due where id = (select routine_id from tasks where id = $1 and not done) and next_due <= $2', [req.params.id, endOfWeek(req.query.today)]);
    await query(`delete from ${table} where id = $1`, [req.params.id]); res.json({ ok: true });
  }));
}
listRoutes('tasks', 'tasks', 'task_people', 'task_id', 'title');
listRoutes('groceries', 'groceries', 'grocery_people', 'grocery_id', 'name');

/* ───────── Settings and calendars ───────── */
app.put('/api/settings', wrap(async (req, res) => {
  const b = req.body || {};
  if (b.layout !== undefined) {
    const layout = cleanLayout(b.layout); // null puts the standard layout back
    if (!layout && b.layout !== null) return void res.status(400).json({ error: 'That layout is not valid.' });
    await setSetting('layout', layout);
  }
  if (b.units === 'f' || b.units === 'c') await setSetting('units', b.units);
  if (b.place && Number.isFinite(b.place.lat) && Number.isFinite(b.place.lon)) await setSetting('place', { name: text(b.place.name, 120) || 'Home', lat: Number(b.place.lat), lon: Number(b.place.lon) });
  res.json({ ok: true });
}));
app.patch('/api/calendars/:id', wrap(async (req, res) => {
  if (typeof req.body.enabled === 'boolean') await query('update calendars set enabled = $2 where id = $1', [req.params.id, req.body.enabled]);
  if (req.body.personId !== undefined) await query('update calendars set person_id = $2 where id = $1', [req.params.id, req.body.personId || null]);
  res.json({ ok: true });
}));
app.post('/api/accounts/:id/sync', needUser, wrap(async (req, res) => { await google.syncCalendars(req.params.id); res.json({ ok: true }); }));
app.delete('/api/accounts/:id', needUser, wrap(async (req, res) => { await query('delete from google_accounts where id = $1', [req.params.id]); res.json({ ok: true }); }));

app.post('/api/events', wrap(async (req, res) => {
  const b = req.body || {}, title = text(b.title, 300), date = String(b.date || '');
  if (!title) return void res.status(400).json({ error: 'Give the event a name.' });
  if (!isDay(date)) return void res.status(400).json({ error: 'Choose a date.' });
  const endDate = b.endDate ? String(b.endDate) : date;
  if (!isDay(endDate) || endDate < date) return void res.status(400).json({ error: 'The last day is before the first.' });
  const rule = ruleFrom(b.repeat, date);
  try {
    res.json(await google.createEvent(String(b.calendarId || ''), { title, date, endDate, allDay: !!b.allDay, start: text(b.start, 5), end: text(b.end, 5), tz: zone(b.timeZone), location: text(b.location, 300) || undefined, repeat: rule ? repeatFrom(rule, date) : undefined }));
  } catch (e: any) { res.status(e.status || 502).json({ error: e.message || 'Google would not add that.' }); }
}));
const zone = (v: unknown) => { try { return new Intl.DateTimeFormat('en-US', { timeZone: String(v) }).resolvedOptions().timeZone; } catch { return 'UTC'; } };
app.get('/api/events/:id/repeat', wrap(async (req, res) => {
  try { res.json(await google.eventRepeat(String(req.query.calendarId || ''), req.params.id, zone(req.query.timeZone))); }
  catch (e: any) { res.status(e.status || 502).json({ error: e.message || 'Google would not say how that repeats.' }); }
}));
/** One event, or with `series` every event of a repeating one. */
app.patch('/api/events/:id', wrap(async (req, res) => {
  const b = req.body || {}, w = b.when, series = typeof b.series === 'string' ? b.series : '';
  if (b.title !== undefined && !text(b.title, 300)) return void res.status(400).json({ error: 'Give the event a name.' });
  if (w && !(isDay(w.date) && isDay(w.endDate) && w.endDate >= w.date)) return void res.status(400).json({ error: 'The last day is before the first.' });
  // The date the rule follows is the event's own, which is read from Google there.
  const r = b.repeat, days = Array.isArray(r?.days) ? r.days.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6) : [];
  if (r && !FREQS.includes(r.freq)) return void res.status(400).json({ error: 'Choose how often it repeats.' });
  try {
    await google.updateEvent(String(b.calendarId || ''), series || req.params.id, {
      title: b.title === undefined ? undefined : text(b.title, 300), location: b.location === undefined ? undefined : text(b.location, 300),
      repeat: r === undefined ? undefined : r ? { freq: r.freq, days } : null, instance: text(b.instance, 1100) || undefined, tz: zone(b.timeZone),
      when: w ? { date: w.date, endDate: w.endDate, allDay: !!w.allDay, start: text(w.start, 5), end: text(w.end, 5), tz: zone(w.timeZone) } : undefined,
    }, !!series);
    res.json({ ok: true });
  } catch (e: any) { res.status(e.status || 502).json({ error: e.message || 'Google would not change that.' }); }
}));
app.delete('/api/events/:id', wrap(async (req, res) => {
  try { await google.deleteEvent(String(req.query.calendarId || ''), req.params.id); res.json({ ok: true }); }
  catch (e: any) { res.status(e.status || 502).json({ error: e.message || 'Google would not delete that.' }); }
}));
app.get('/api/events', wrap(async (req, res) => {
  const from = text(req.query.from, 40), to = text(req.query.to, 40);
  if (!from || !to || isNaN(+new Date(from)) || isNaN(+new Date(to))) return void res.status(400).json({ error: 'from and to required' });
  if (DEMO && !(await query('select 1 from google_accounts limit 1')).length) {
    const ids = (await query('select id from people order by sort, created_at')).map(p => p.id);
    return void res.json(demoEvents(from, to, ids));
  }
  res.json(await google.listEvents(from, to));
}));

/* ───────── Banks and cards (Plaid). Only a signed-in person connects or changes them; a wall display never can. ───────── */
const bank = (fn: (req: Request) => Promise<unknown>) => [needUser, wrap(async (req, res) => {
  if (!plaid.configured()) return void res.status(501).json({ error: 'Plaid is not set up on the server yet. See the README.' });
  try { res.json((await fn(req)) ?? { ok: true }); } catch (e: any) { res.status(e.status || 502).json({ error: e.message || 'Plaid could not do that.' }); }
})];
app.post('/api/plaid/link', bank(async req => ({ token: await plaid.linkToken(req.auth!.id, text(req.body.itemId, 60) || undefined) })));
app.post('/api/plaid/connect', bank(async req => ({ id: await plaid.connect(text(req.body.publicToken, 300), { id: text(req.body.institution?.id, 60), name: text(req.body.institution?.name, 80) }) })));
app.post('/api/plaid/items/:id/sync', bank(req => plaid.syncItem(req.params.id)));
app.delete('/api/plaid/items/:id', bank(req => plaid.disconnect(req.params.id)));
app.patch('/api/plaid/accounts/:id', bank(async req => { if (typeof req.body.counted === 'boolean') await query('update plaid_accounts set counted = $2 where id = $1', [req.params.id, req.body.counted]); }));
app.get('/api/money', wrap(async (req, res) => {
  const today = req.query.today;
  if (!isDay(today)) return void res.status(400).json({ error: 'today required' });
  res.json(DEMO && !(await query('select 1 from plaid_items limit 1')).length ? demoMoney(today) : await money(today));
}));

/* ───────── Cars and the home battery ───────── */
app.get('/api/energy', wrap(async (_req, res) => { const e = await energy.latest(); res.json(DEMO && !e.home ? demoEnergy() : e); }));
app.get('/api/cars', wrap(async (_req, res) => { const c = await cars.list(); res.json(DEMO && !c.cars.length ? demoCars() : c); }));
app.post('/api/cars/token', needUser, wrap(async (_req, res) => res.json({ token: await cars.newToken() })));
app.delete('/api/cars/token', needUser, wrap(async (_req, res) => { await cars.disconnect(); res.json({ ok: true }); }));

/* ───────── Weather (Open-Meteo: free, no key) ───────── */
const wxCache = new Map<string, { at: number; data: unknown }>();
app.get('/api/weather', wrap(async (_req, res) => {
  const p = await getSetting<{ lat: number; lon: number } | null>('place', null);
  if (!p) return void res.status(409).json({ error: 'no-place' });
  const unit = (await getSetting('units', 'f')) === 'c' ? 'celsius' : 'fahrenheit';
  const key = `${p.lat},${p.lon},${unit}`, hit = wxCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60e3) return void res.json(hit.data);
  const q = new URLSearchParams({
    latitude: String(p.lat), longitude: String(p.lon), timezone: 'auto', temperature_unit: unit, past_days: '7', forecast_days: '16',
    current: 'temperature_2m,apparent_temperature,weather_code,is_day',
    hourly: 'temperature_2m,weather_code,is_day,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunset',
  });
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!r.ok) { if (hit) return void res.json(hit.data); return void res.status(502).json({ error: 'weather unavailable' }); }
  const data = await r.json(); wxCache.set(key, { at: Date.now(), data }); res.json(data);
}));
app.get('/api/geocode', wrap(async (req, res) => {
  const q = text(req.query.q, 80); if (q.length < 2) return void res.json([]);
  const j = (await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=${encodeURIComponent(q)}`)).json()) as any;
  res.json((j.results || []).map((x: any) => ({ name: [x.name, x.admin1, x.country].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude })));
}));

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err.message);
  res.status(500).json({ error: err.message });
});

export default app;
