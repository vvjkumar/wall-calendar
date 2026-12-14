// A small JSON-file store: tasks, groceries, settings and the Google refresh token live in data/store.json.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export type Tag = 'today' | 'week' | 'backlog';
export interface Task { id: string; title: string; tag: Tag; done: boolean; created: number }
export interface Grocery { id: string; name: string; done: boolean; created: number }
export interface Place { name: string; lat: number; lon: number }
export interface Settings { place?: Place; units: 'f' | 'c'; calendarIds: string[] }
export interface GoogleAuth { refreshToken: string; email?: string; accessToken?: string; expiresAt?: number }
export interface Store { tasks: Task[]; groceries: Grocery[]; settings: Settings; google?: GoogleAuth; seeded?: boolean }

const DIR = path.resolve(process.env.DATA_DIR || 'data');
const FILE = path.join(DIR, 'store.json');

const blank = (): Store => ({ tasks: [], groceries: [], settings: { units: 'f', calendarIds: ['primary'] } });

function load(): Store {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Partial<Store>;
    const b = blank();
    return { ...b, ...raw, settings: { ...b.settings, ...(raw.settings || {}) } };
  } catch {
    return blank();
  }
}

export const store: Store = load();
export const uid = () => crypto.randomUUID();

/** Write atomically so a power cut never leaves half a file. */
export function save() {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
}
