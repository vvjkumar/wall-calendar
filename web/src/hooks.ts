import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './lib/api';
import { buildWeather, type Wx } from './lib/weather';
import { dateKey } from './lib/dates';
import type { AppState, CalEvent, Cars, Energy, Money } from './lib/types';

export function useInterval(fn: () => void, ms: number) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => { const id = setInterval(() => ref.current(), ms); return () => clearInterval(id); }, [ms]);
}

/** The current time, ticking every few seconds. */
export function useNow(ms = 5000) {
  const [now, set] = useState(() => new Date());
  useInterval(() => set(new Date()), ms);
  return now;
}

/** Tasks, groceries and settings from the server, refreshed every 30 seconds so a phone and the wall stay in step. */
export function useAppState() {
  const [state, setState] = useState<AppState | null>(null);
  const [offline, setOffline] = useState(false);
  const load = useCallback(async () => {
    try { setState(await api.get<AppState>(`/api/state?today=${dateKey(new Date())}`)); setOffline(false); } catch { setOffline(true); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useInterval(load, 30_000);
  return { state, setState, reload: load, offline };
}

export function useWeather(enabled: boolean, version: string) {
  const [wx, setWx] = useState<Wx | null>(null);
  const load = useCallback(async () => {
    if (!enabled) { setWx(null); return; }
    try { setWx(buildWeather(await api.get('/api/weather'))); } catch { /* keep the last good forecast on screen */ }
  }, [enabled, version]);
  useEffect(() => { load(); }, [load]);
  useInterval(load, 10 * 60_000);
  return wx;
}

/** Card and spending totals. A bank that was only just connected is looked at again every minute. */
export function useMoney(enabled: boolean) {
  const [money, setMoney] = useState<Money | null>(null);
  const [stale, setStale] = useState(false);
  const reload = useCallback(async () => {
    if (!enabled) return;
    try { setMoney(await api.get<Money>(`/api/money?today=${dateKey(new Date())}`)); setStale(false); } catch { setStale(true); }
  }, [enabled]);
  useEffect(() => { reload(); }, [reload]);
  useInterval(reload, money && !stale && !money.banks.some(b => b.status === 'pending') ? 10 * 60_000 : 60_000);
  return { money, stale, reload };
}

export function useCars(enabled: boolean) {
  const [cars, setCars] = useState<Cars | null>(null);
  const [stale, setStale] = useState(false);
  const reload = useCallback(async () => {
    if (!enabled) return;
    try { setCars(await api.get<Cars>('/api/cars')); setStale(false); } catch { setStale(true); }
  }, [enabled]);
  useEffect(() => { reload(); }, [reload]);
  useInterval(reload, 60_000);
  return { cars, stale, reload };
}

export function useEnergy(enabled: boolean) {
  const [energy, setEnergy] = useState<Energy | null>(null);
  const [stale, setStale] = useState(false);
  const reload = useCallback(async () => {
    if (!enabled) return;
    try { setEnergy(await api.get<Energy>('/api/energy')); setStale(false); } catch { setStale(true); }
  }, [enabled]);
  useEffect(() => { reload(); }, [reload]);
  useInterval(reload, 60_000);
  return { energy, stale };
}

/** Events between two dates. Changes made in Google Calendar show within a minute, or as soon as the page is looked at again. */
export function useEvents(from: Date, to: Date, version: string) {
  const [events, setEvents] = useState<CalEvent[]>([]);
  const key = `${from.toISOString()}|${to.toISOString()}|${version}`;
  const load = useCallback(async () => {
    try { setEvents(await api.get<CalEvent[]>(`/api/events?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`)); } catch { /* keep what we have */ }
  }, [key]);
  useEffect(() => { load(); }, [load]);
  useInterval(load, 60_000);
  useEffect(() => {
    const seen = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', seen); return () => document.removeEventListener('visibilitychange', seen);
  }, [load]);
  return events;
}

/** Keeps a wall display awake and refreshes the page once a night so it never drifts. */
export function useKiosk() {
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    const ask = async () => { try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* not supported or denied */ } };
    ask();
    const vis = () => { if (document.visibilityState === 'visible') ask(); };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); lock?.release(); };
  }, []);
  useInterval(() => { const d = new Date(); if (d.getHours() === 3 && d.getMinutes() < 2 && performance.now() > 10 * 60_000) location.reload(); }, 60_000);
}
