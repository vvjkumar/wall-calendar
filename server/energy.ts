// The home battery, as told by the helper beside TeslaMate (teslamate/powerwall). It uses the car's token.
import { query } from './db.js';
import type { Energy } from '../web/src/lib/types.js';

const WATTS = ['batteryW', 'solarW', 'homeW', 'gridW'];
const given = (v: unknown) => v !== undefined && v !== null;

/** One home. Each reading replaces the last, so a figure Tesla did not give shows as unknown rather than old. */
export async function store(b: any): Promise<boolean> {
  if (!b || typeof b.battery !== 'number' || !(b.battery >= 0 && b.battery <= 100)) return false;
  if (!WATTS.every(k => { const v: unknown = b[k]; return !given(v) || (typeof v === 'number' && Math.abs(v) <= 1e6); })) return false;
  await query(`insert into energy (id, battery, battery_w, solar_w, home_w, grid_w, received_at) values ('home', $1, $2, $3, $4, $5, now())
    on conflict (id) do update set battery = excluded.battery, battery_w = excluded.battery_w, solar_w = excluded.solar_w, home_w = excluded.home_w, grid_w = excluded.grid_w, received_at = now()`,
  [b.battery, ...WATTS.map(k => (given(b[k]) ? Math.round(b[k] as number) : null))]);
  return true;
}

export async function latest(): Promise<Energy> {
  const [tokens, rows] = await Promise.all([query('select 1 from car_tokens limit 1'), query('select * from energy limit 1')]);
  const r = rows[0];
  return {
    connected: tokens.length > 0,
    home: r ? { battery: r.battery, batteryW: r.battery_w, solarW: r.solar_w, homeW: r.home_w, gridW: r.grid_w, receivedAt: new Date(r.received_at).toISOString() } : null,
  };
}
