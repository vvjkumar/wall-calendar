import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './testing.js';

const G = 'https://calendar.test';
let events: Record<string, any> = {}, sent: { method: string; id: string; body: any }[] = [];
const real = globalThis.fetch;
globalThis.fetch = (async (url: any, init?: any) => {
  if (!String(url).startsWith(G)) return real(url, init);
  const id = decodeURIComponent(new URL(String(url)).pathname.split('/events/')[1] ?? ''), method = init?.method ?? 'GET';
  if (method === 'GET') return events[id] ? Response.json(events[id]) : Response.json({ error: { message: 'Not Found' } }, { status: 404 });
  sent.push({ method, id, body: JSON.parse(init.body) });
  return Response.json({ id: id || 'new1' });
}) as typeof fetch;

let app: Awaited<ReturnType<typeof startApp>>;
before(async () => {
  app = await startApp({ GOOGLE_CAL_BASE: G });
  const { query } = await import('./db.js'), google = await import('./google.js');
  const account = await google.saveAccount('test@example.com', 'refresh', 'access', 3000, google.WRITE_SCOPE);
  await query("insert into calendars (id, account_id, gcal_id, name, enabled, role) values ('cal', $1, 'me', 'Mine', true, 'owner')", [account]);
});
after(() => { globalThis.fetch = real; return app.close(); });
beforeEach(() => { sent = []; events = {}; });

const call = (method: string, path: string, body?: unknown) => real(app.url + path, { method, headers: { cookie: app.displayCookie, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const change = (id: string, body: object) => call('PATCH', `/api/events/${id}`, { calendarId: 'cal', timeZone: 'America/New_York', ...body });
const timed = (date: string, more = {}) => ({ start: { dateTime: `${date}T10:00:00-05:00`, timeZone: 'America/New_York' }, end: { dateTime: `${date}T11:00:00-05:00`, timeZone: 'America/New_York' }, ...more });
const allDay = (date: string, more = {}) => ({ start: { date }, end: { date }, ...more });

test('a new event is sent to Google with each kind of repeat', async () => {
  const want = { weekly: 'RRULE:FREQ=WEEKLY;WKST=SU;BYDAY=WE', biweekly: 'RRULE:FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=WE', monthly: 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1;BYSETPOS', yearly: 'RRULE:FREQ=YEARLY' };
  for (const [freq, rule] of Object.entries(want)) {
    sent = [];
    const r = await call('POST', '/api/events', { calendarId: 'cal', title: 'Party', date: '2026-12-30', allDay: true, repeat: { freq, days: [] } });
    assert.equal(r.status, 200);
    assert.equal(sent[0].body.recurrence[0], freq === 'monthly' ? 'RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1' : rule, freq);
  }
});
test('an event already there can be made to repeat, keeping its time and zone', async () => {
  events.one = timed('2026-12-30');
  assert.equal((await change('one', { repeat: { freq: 'yearly', days: [] } })).status, 200);
  assert.deepEqual(sent[0].body.recurrence, ['RRULE:FREQ=YEARLY']);
  assert.equal(sent[0].body.start.timeZone, 'America/New_York');
  assert.equal(sent[0].body.start.dateTime, '2026-12-30T10:00:00-05:00');
});
test('a new date given in the same save is the one the repeat follows', async () => {
  events.one = timed('2026-12-30');
  await change('one', { repeat: { freq: 'weekly', days: [] }, when: { date: '2027-01-01', endDate: '2027-01-01', allDay: false, start: '09:00', end: '10:00', timeZone: 'America/New_York' } });
  assert.deepEqual(sent[0].body.recurrence, ['RRULE:FREQ=WEEKLY;WKST=SU;BYDAY=FR']);
  assert.equal(sent[0].body.start.dateTime, '2027-01-01T09:00:00');
});
test('the repeat of a series is read back with its first date', async () => {
  events.s1 = allDay('2026-12-02', { recurrence: ['RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=WE'] });
  assert.deepEqual(await (await call('GET', '/api/events/s1/repeat?calendarId=cal')).json(), { date: '2026-12-02', repeat: { freq: 'biweekly', days: [3], from: '2026-12-02' } });
  events.s2 = allDay('2026-12-02', { recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=1WE'] });
  assert.equal(((await (await call('GET', '/api/events/s2/repeat?calendarId=cal')).json()) as any).repeat, 'other');
});
test('changing how a series repeats keeps its end and its skipped dates', async () => {
  events.s1 = allDay('2026-12-02', { recurrence: ['EXDATE;VALUE=DATE:20261216', 'RRULE:FREQ=WEEKLY;UNTIL=20271231'] });
  events.i1 = allDay('2026-12-30');
  await change('s1', { series: 's1', instance: 'i1', repeat: { freq: 'monthly', days: [] } });
  assert.equal(sent[0].id, 's1');
  assert.deepEqual(sent[0].body.recurrence, ['RRULE:FREQ=MONTHLY;BYMONTHDAY=2;UNTIL=20271231', 'EXDATE;VALUE=DATE:20261216']);
});
test('stopping a series keeps everything up to the one opened', async () => {
  events.s1 = allDay('2026-12-02', { recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=WE;COUNT=20'] });
  events.i1 = allDay('2026-12-30', { originalStartTime: { date: '2026-12-30' } });
  await change('s1', { series: 's1', instance: 'i1', repeat: null });
  assert.deepEqual(sent[0].body, { recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=WE;UNTIL=20261230'] });
  sent = [];
  events.s2 = timed('2026-12-02', { recurrence: ['RRULE:FREQ=DAILY'] });
  events.i2 = timed('2026-12-31', { originalStartTime: { dateTime: '2026-12-30T10:00:00-05:00' } }); // moved: its own place in the series counts
  await change('s2', { series: 's2', instance: 'i2', repeat: null });
  assert.deepEqual(sent[0].body.recurrence, ['RRULE:FREQ=DAILY;UNTIL=20261230T150000Z']);
});
test('a series that was stopped can be started again', async () => {
  events.s1 = allDay('2026-12-02', { recurrence: ['RRULE:FREQ=WEEKLY;UNTIL=20261230'] });
  events.i1 = allDay('2026-12-30');
  await change('s1', { series: 's1', instance: 'i1', repeat: { freq: 'weekly', days: [] } });
  assert.deepEqual(sent[0].body.recurrence, ['RRULE:FREQ=WEEKLY;WKST=SU;BYDAY=WE']);
});
test('one event of a series cannot be given its own repeat', async () => {
  events.i1 = allDay('2026-12-30', { recurringEventId: 's1' });
  assert.equal((await change('i1', { repeat: { freq: 'daily', days: [] } })).status, 400);
  assert.equal(sent.length, 0);
});
