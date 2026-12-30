// Postgres: Neon (or any Postgres) when DATABASE_URL is set, otherwise an embedded Postgres (PGlite) in ./data.
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

export type Row = Record<string, any>;
export type Query = (sql: string, params?: unknown[]) => Promise<Row[]>;
interface Driver { query: Query; exec(sql: string): Promise<void>; tx<T>(fn: (q: Query) => Promise<T>): Promise<T> }

async function make(): Promise<Driver> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 15000, idleTimeoutMillis: 20000 });
    pool.on('error', () => { /* an idle connection dropped; the pool opens a new one */ });
    return {
      query: async (s, p) => (await pool.query(s, p as any[])).rows, exec: async s => { await pool.query(s); },
      tx: async fn => {
        const c = await pool.connect(); let broken: Error | undefined;
        try { await c.query('begin'); const out = await fn(async (s, p) => (await c.query(s, p as any[])).rows); await c.query('commit'); return out; }
        catch (e) { await c.query('rollback').catch(err => { broken = err; }); throw e; } finally { c.release(broken); }
      },
    };
  }
  if (process.env.VERCEL) throw new Error('No database yet: connect a Neon Postgres database to this Vercel project (Storage tab) so DATABASE_URL is set, then redeploy.');
  const { PGlite } = await import('@electric-sql/pglite'); // local only: an embedded Postgres in ./data
  const dir = path.join(path.resolve(process.env.DATA_DIR || 'data'), 'pglite');
  fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  return { query: async (s, p) => (await db.query(s, p as any[])).rows as Row[], exec: async s => { await db.exec(s); },
    tx: fn => db.transaction(t => fn(async (s, p) => (await t.query(s, p as any[])).rows as Row[])) };
}

let started: Promise<Driver> | null = null;
const driver = () => (started ??= make());
export const query = async (sql: string, params: unknown[] = []) => (await driver()).query(sql, params);
/** Runs several statements that all take effect, or none. */
export const tx = async <T,>(fn: (q: Query) => Promise<T>): Promise<T> => (await driver()).tx(fn);

const SCHEMA = `
create table if not exists people (
  id text primary key, name text not null, role text not null default 'adult', tone int not null default 0,
  avatar text, email text, sort int not null default 0, created_at timestamptz not null default now()
);
create table if not exists tasks (
  id text primary key, title text not null, tag text not null default 'today', done boolean not null default false,
  done_at timestamptz, created_at timestamptz not null default now(), created_by text
);
create table if not exists task_people (
  task_id text not null references tasks(id) on delete cascade, person_id text not null references people(id) on delete cascade,
  primary key (task_id, person_id)
);
create table if not exists groceries (
  id text primary key, name text not null, done boolean not null default false,
  done_at timestamptz, created_at timestamptz not null default now(), created_by text
);
create table if not exists grocery_people (
  grocery_id text not null references groceries(id) on delete cascade, person_id text not null references people(id) on delete cascade,
  primary key (grocery_id, person_id)
);
create table if not exists settings (key text primary key, value jsonb not null);
create table if not exists google_accounts (
  id text primary key, email text unique not null, refresh_enc text not null, created_at timestamptz not null default now()
);
create table if not exists calendars (
  id text primary key, account_id text not null references google_accounts(id) on delete cascade, gcal_id text not null,
  name text not null, color text, person_id text references people(id) on delete set null, enabled boolean not null default false
);
create table if not exists devices (
  id text primary key, name text not null, created_at timestamptz not null default now(), last_seen timestamptz
);
create table if not exists routines (
  id text primary key, title text not null, tag text not null default 'today', freq text not null, days int[] not null default '{}',
  next_due text not null, created_at timestamptz not null default now()
);
create table if not exists routine_people (
  routine_id text not null references routines(id) on delete cascade, person_id text not null references people(id) on delete cascade,
  primary key (routine_id, person_id)
);
alter table tasks add column if not exists routine_id text references routines(id) on delete set null;
alter table routines add column if not exists anchor text;
alter table routines add column if not exists made text;
alter table tasks add column if not exists pos double precision;
update tasks set pos = extract(epoch from created_at) where pos is null;
alter table tasks alter column pos set default extract(epoch from now());
alter table google_accounts add column if not exists can_write boolean not null default false;
alter table calendars add column if not exists role text;
create table if not exists plaid_items (
  id text primary key, access_enc text not null, institution_id text, name text not null, cursor text, status text not null default 'pending',
  checked_at timestamptz, synced_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists plaid_accounts (
  id text primary key, item_id text not null references plaid_items(id) on delete cascade, name text not null, mask text, type text, subtype text,
  current numeric, currency text, counted boolean not null default true, duplicate boolean not null default false
);
alter table plaid_items add column if not exists bank_at timestamptz;
alter table plaid_accounts add column if not exists gone boolean not null default false;
create table if not exists plaid_transactions (
  id text primary key, account_id text not null references plaid_accounts(id) on delete cascade, date text not null, amount numeric not null,
  currency text, category text, detail text
);
create index if not exists plaid_transactions_date on plaid_transactions (date);
create table if not exists car_tokens (id text primary key, hash text unique not null, created_at timestamptz not null default now(), last_used timestamptz);
create table if not exists cars (
  id text primary key, name text, battery int, range_km double precision, charging text, state text, plugged_in boolean, reported_at timestamptz, received_at timestamptz not null
);
create table if not exists energy (
  id text primary key, battery double precision not null, battery_w int, solar_w int, home_w int, grid_w int, received_at timestamptz not null
);
create table if not exists pairings (
  code text primary key, secret text not null, device_id text, name text, approved boolean not null default false, expires_at timestamptz not null
);
`;

/** Creates the tables once per process. A failed attempt (a sleeping database, a dropped TLS connection) is retried, never cached. */
let schema: Promise<void> | null = null;
async function ensure(): Promise<void> {
  let last: unknown;
  for (let i = 0; i < 4; i++) {
    try { await (await driver()).exec(SCHEMA); return; } catch (e) {
      last = e;
      if (/No database yet/.test(String((e as Error)?.message))) throw e;
      await new Promise(r => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw last;
}
export const ready: PromiseLike<void> = {
  then: (ok, bad) => (schema ??= ensure().catch(e => { schema = null; throw e; })).then(ok, bad),
};

export const getSetting = async <T,>(key: string, fallback: T): Promise<T> => {
  const r = await query('select value from settings where key = $1', [key]);
  return r.length ? (r[0].value as T) : fallback;
};
export const setSetting = (key: string, value: unknown) =>
  query('insert into settings (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value', [key, JSON.stringify(value)]);
