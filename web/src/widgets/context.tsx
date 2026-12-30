import { createContext, useContext } from 'react';
import type { Jump } from '../components/Agenda';
import type { Wx } from '../lib/weather';
import type { Cars, Energy, Money } from '../lib/types';

/** What the wall's widgets share. The calendar and the list of events stay in step through it, wherever they are placed. */
export interface WallCtx {
  now: Date; today: Date; selected: Date; view: { y: number; m: number }; jump: Jump; counts: Map<string, number>; wx: Wx | null; calKey: string; money: { money: Money | null; stale: boolean }; cars: { cars: Cars | null; stale: boolean }; energy: { energy: Energy | null; stale: boolean };
  pick: (d: Date) => void; follow: (d: Date) => void; navMonth: (n: number) => void;
}
export const WallContext = createContext<WallCtx | null>(null);
export const useWall = () => useContext(WallContext)!;
