import type { HomeEnergy } from './types.js';

const OFFLINE_MS = 15 * 60_000; // the helper reports every minute
const IDLE_W = 100; // less than this either way is nothing happening

export const kw = (w: number | null) => (w === null ? '–' : w < IDLE_W ? '0 kW' : `${(w / 1000).toFixed(1)} kW`);
export const gridText = (w: number | null) => (w === null ? '–' : Math.abs(w) < IDLE_W ? '0 kW' : `${kw(Math.abs(w))} ${w > 0 ? 'in' : 'out'}`);

export function batteryStatus(e: HomeEnergy, now: Date): string {
  if (+now - +new Date(e.receivedAt) > OFFLINE_MS) return 'Offline';
  if (e.batteryW === null) return '';
  return e.batteryW <= -IDLE_W ? 'Charging' : e.batteryW >= IDLE_W ? 'Powering the home' : 'Standing by';
}
