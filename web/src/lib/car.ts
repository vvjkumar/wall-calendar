import type { Car, Cars } from './types.js';

const OFFLINE_MS = 15 * 60_000; // the helper gets in touch every 5 minutes, even while the car sleeps

/** The chosen car, or the only one. Null when it has to be chosen, or the chosen one is gone. */
export const pickCar = (c: Cars, carId?: string): Car | null => (carId ? c.cars.find(x => x.id === carId) ?? null : c.cars.length === 1 ? c.cars[0] : null);

export const rangeText = (km: number | null, units: 'f' | 'c') => (km === null ? '' : units === 'f' ? `${Math.round(km * 0.621371)} mi` : `${Math.round(km)} km`);

export function carStatus(c: Car, now: Date): string {
  if (+now - +new Date(c.receivedAt) > OFFLINE_MS) return 'TeslaMate offline';
  if (c.charging === 'Charging') return 'Charging';
  if (c.pluggedIn) return 'Plugged in';
  if (c.state === 'asleep') return 'Asleep';
  return c.state === 'driving' ? 'Driving' : 'Parked';
}
