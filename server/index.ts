// Homeboard server: a small JSON API, Google sign-in, a weather proxy, and the built web app.
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { store, save, uid, type Tag } from './store.js';
import * as google from './google.js';
import { demoEvents, seedDemo } from './demo.js';

const PORT = Number(process.env.PORT || 3000);
const DEMO = process.env.DEMO === '1';
if (DEMO) seedDemo();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '50kb' }));

const TAGS: Tag[] = ['today', 'week', 'backlog'];
const text = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);
const wrap = (fn: express.RequestHandler): express.RequestHandler => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* ───────── State ───────── */
app.get('/api/state', (_req, res) => {
  res.json({
    tasks: store.tasks, groceries: store.groceries, settings: store.settings, demo: DEMO,
    google: { configured: google.configured(), connected: !!store.google, email: store.google?.email },
  });
});

/* ───────── Tasks ───────── */
app.post('/api/tasks', (req, res) => {
  const title = text(req.body.title); if (!title) return void res.status(400).json({ error: 'title required' });
  const tag: Tag = TAGS.includes(req.body.tag) ? req.body.tag : 'today';
  const t = { id: uid(), title, tag, done: false, created: Date.now() };
  store.tasks.push(t); save(); res.json(t);
});
app.patch('/api/tasks/:id', (req, res) => {
  const t = store.tasks.find(x => x.id === req.params.id); if (!t) return void res.status(404).json({ error: 'not found' });
  if (typeof req.body.done === 'boolean') t.done = req.body.done;
  if (TAGS.includes(req.body.tag)) t.tag = req.body.tag;
  if (req.body.title !== undefined && text(req.body.title)) t.title = text(req.body.title);
  save(); res.json(t);
});
app.delete('/api/tasks', (req, res) => {
  if (req.query.done === '1') { store.tasks = store.tasks.filter(t => !t.done); save(); }
  res.json({ ok: true });
});
app.delete('/api/tasks/:id', (req, res) => { store.tasks = store.tasks.filter(t => t.id !== req.params.id); save(); res.json({ ok: true }); });

/* ───────── Groceries ───────── */
app.post('/api/groceries', (req, res) => {
  const name = text(req.body.name); if (!name) return void res.status(400).json({ error: 'name required' });
  const g = { id: uid(), name, done: false, created: Date.now() };
  store.groceries.push(g); save(); res.json(g);
});
app.patch('/api/groceries/:id', (req, res) => {
  const g = store.groceries.find(x => x.id === req.params.id); if (!g) return void res.status(404).json({ error: 'not found' });
  if (typeof req.body.done === 'boolean') g.done = req.body.done;
  if (req.body.name !== undefined && text(req.body.name)) g.name = text(req.body.name);
  save(); res.json(g);
});
app.delete('/api/groceries', (req, res) => {
  if (req.query.done === '1') { store.groceries = store.groceries.filter(g => !g.done); save(); }
  res.json({ ok: true });
});
app.delete('/api/groceries/:id', (req, res) => { store.groceries = store.groceries.filter(g => g.id !== req.params.id); save(); res.json({ ok: true }); });

/* ───────── Settings ───────── */
app.put('/api/settings', (req, res) => {
  const b = req.body || {};
  if (b.units === 'f' || b.units === 'c') store.settings.units = b.units;
  if (Array.isArray(b.calendarIds)) store.settings.calendarIds = b.calendarIds.map((x: unknown) => text(x, 300)).filter(Boolean).slice(0, 20);
  if (b.place && Number.isFinite(b.place.lat) && Number.isFinite(b.place.lon)) {
    store.settings.place = { name: text(b.place.name, 120) || 'Home', lat: Number(b.place.lat), lon: Number(b.place.lon) };
  }
  save(); res.json(store.settings);
});

/* ───────── Weather (Open-Meteo: free, no key) ───────── */
const wxCache = new Map<string, { at: number; data: unknown }>();
app.get('/api/weather', wrap(async (_req, res) => {
  const p = store.settings.place; if (!p) return void res.status(409).json({ error: 'no-place' });
  const unit = store.settings.units === 'c' ? 'celsius' : 'fahrenheit';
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
  const data = await r.json();
  wxCache.set(key, { at: Date.now(), data }); res.json(data);
}));
app.get('/api/geocode', wrap(async (req, res) => {
  const q = text(req.query.q, 80); if (q.length < 2) return void res.json([]);
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=${encodeURIComponent(q)}`);
  const j = (await r.json()) as any;
  res.json((j.results || []).map((x: any) => ({ name: [x.name, x.admin1, x.country].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude })));
}));

/* ───────── Calendar ───────── */
app.get('/api/calendars', wrap(async (_req, res) => {
  if (!store.google) return void res.json([]);
  res.json(await google.listCalendars());
}));
app.get('/api/events', wrap(async (req, res) => {
  const from = text(req.query.from, 40), to = text(req.query.to, 40);
  if (!from || !to || isNaN(+new Date(from)) || isNaN(+new Date(to))) return void res.status(400).json({ error: 'from and to required' });
  if (store.google) return void res.json(await google.listEvents(store.settings.calendarIds.length ? store.settings.calendarIds : ['primary'], from, to));
  res.json(DEMO ? demoEvents(from, to) : []);
}));

/* ───────── Google sign-in ───────── */
let pendingState = '';
app.get('/auth/google', (_req, res) => {
  if (!google.configured()) return void res.status(501).send('Google sign-in is not set up. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env (see the README).');
  pendingState = crypto.randomBytes(16).toString('hex');
  res.redirect(google.authUrl(pendingState));
});
app.get('/auth/google/callback', wrap(async (req, res) => {
  const { code, state, error } = req.query as Record<string, string>;
  if (error) return void res.redirect('/?google=denied');
  if (!code || !state || state !== pendingState) return void res.status(400).send('Sign-in expired. Close this tab and try again.');
  pendingState = '';
  await google.handleCallback(code);
  res.redirect('/?google=connected');
}));
app.post('/auth/google/disconnect', (_req, res) => { google.disconnect(); res.json({ ok: true }); });

/* ───────── The web app ───────── */
const dist = path.resolve('dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err.message);
  res.status(502).json({ error: err.message });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Homeboard on http://localhost:${PORT}${DEMO ? ' (demo data)' : ''}${fs.existsSync(dist) ? '' : '  (no build yet: run "npm run build", or use "npm run dev")'}`);
});
