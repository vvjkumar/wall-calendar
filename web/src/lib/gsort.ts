import { useState } from 'react';
import type { Item } from './types';

export type GSort = 'new' | 'old' | 'az';
export const GSORTS: [GSort, string][] = [['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z']];
const KEY = 'hb-gsort';

/** How this screen orders the grocery list. Remembered per device. */
export function useGrocerySort(): [GSort, (s: GSort) => void] {
  const [sort, set] = useState<GSort>(() => { try { const v = localStorage.getItem(KEY); return v === 'old' || v === 'az' ? v : 'new'; } catch { return 'new'; } });
  return [sort, s => { set(s); try { localStorage.setItem(KEY, s); } catch { /* private mode */ } }];
}
export const sortGroceries = (list: Item[], by: GSort) => [...list].sort((a, b) =>
  by === 'az' ? a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) : by === 'old' ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt));
