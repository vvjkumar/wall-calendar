// The car, as told by a small helper beside TeslaMate at home (see teslamate/). Its token can report readings and do nothing else.
import crypto from 'node:crypto';
import { query, tx } from './db.js';
import { randomToken, uid } from './secure.js';
import type { Cars } from '../web/src/lib/types.js';

const hash = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

/** The token is random and long, so a plain hash is enough: what is stored cannot be turned back into it. */
export async function newToken(): Promise<string> {
  const token = `hbcar_${randomToken()}`;
  await tx(async q => { await q('delete from car_tokens'); await q('insert into car_tokens (id, hash) values ($1, $2)', [uid(), hash(token)]); });
  return token;
}
export const disconnect = () => tx(async q => { await q('delete from car_tokens'); await q('delete from cars'); await q('delete from energy'); });
export async function tokenOk(header: string | undefined): Promise<boolean> {
  const token = /^Bearer (\S{1,200})$/.exec(header || '')?.[1];
  return !!token && (await query('update car_tokens set last_used = now() where hash = $1 returning id', [hash(token)])).length > 0;
}

const between = (v: unknown, min: number, max: number) => typeof v === 'number' && v >= min && v <= max;
const short = (v: unknown) => typeof v === 'string' && v.length <= 60;
const CHECKS: Record<string, (v: unknown) => boolean> = {
  name: short, charging: short, state: short, pluggedIn: v => typeof v === 'boolean', battery: v => between(v, 0, 100), rangeKm: v => between(v, 0, 2000),
  reportedAt: v => typeof v === 'string' && +new Date(v) <= Date.now() + 5 * 60e3, // clocks differ a little; an unreadable date fails too
};
const given = (v: unknown) => v !== undefined && v !== null;

/** False when any reading makes no sense, and then none is stored. A field left out keeps its last value. */
export async function store(cars: unknown): Promise<boolean> {
  if (!Array.isArray(cars) || cars.length > 10) return false;
  if (!cars.every(c => c && typeof c.id === 'string' && c.id && short(c.id) && Object.entries(CHECKS).every(([k, ok]) => !given(c[k]) || ok(c[k])))) return false;
  await tx(async q => {
    for (const c of cars) await q(`insert into cars (id, name, battery, range_km, charging, state, plugged_in, reported_at, received_at) values ($1, $2, $3, $4, $5, $6, $7, $8, now())
      on conflict (id) do update set name = coalesce(excluded.name, cars.name), battery = coalesce(excluded.battery, cars.battery), range_km = coalesce(excluded.range_km, cars.range_km),
        charging = coalesce(excluded.charging, cars.charging), state = coalesce(excluded.state, cars.state), plugged_in = coalesce(excluded.plugged_in, cars.plugged_in),
        reported_at = coalesce(excluded.reported_at, cars.reported_at), received_at = now()`,
    [c.id, c.name || null, given(c.battery) ? Math.round(c.battery) : null, c.rangeKm ?? null, c.charging || null, c.state || null, c.pluggedIn ?? null, c.reportedAt ?? null]);
  });
  return true;
}

export async function list(): Promise<Cars> {
  const [tokens, cars] = await Promise.all([query('select 1 from car_tokens limit 1'), query('select * from cars order by id')]);
  return {
    connected: tokens.length > 0,
    cars: cars.map(c => ({
      id: c.id, name: c.name || 'Car', battery: c.battery, rangeKm: c.range_km, charging: c.charging, state: c.state, pluggedIn: c.plugged_in,
      reportedAt: c.reported_at ? new Date(c.reported_at).toISOString() : null, receivedAt: new Date(c.received_at).toISOString(),
    })),
  };
}
