// Arranging the wall works on a copy, so the refresh every 30 seconds cannot undo a half-finished move.
import { addWidget, DEFAULT_LAYOUT, type Widget, type WidgetConfig, type WidgetType } from './widgets.js';

/** null: not editing */
export type Draft = Widget[] | null;
export type DraftAction =
  | { do: 'start'; from: Widget[] }
  | { do: 'move'; to: readonly { i: string; x: number; y: number; w: number; h: number }[] }
  | { do: 'add'; type: WidgetType; id: string }
  | { do: 'remove'; id: string }
  | { do: 'config'; id: string; config: WidgetConfig }
  | { do: 'reset' } | { do: 'stop' };

export function draftReducer(d: Draft, a: DraftAction): Draft {
  if (a.do === 'start') return a.from;
  if (!d || a.do === 'stop') return null;
  switch (a.do) {
    case 'add': return addWidget(d, a.type, a.id);
    case 'remove': return d.filter(w => w.id !== a.id);
    case 'config': return d.map(w => (w.id === a.id ? { ...w, config: { ...w.config, ...a.config } } : w));
    case 'reset': return DEFAULT_LAYOUT;
    case 'move': {
      let changed = false;
      const next = d.map(w => {
        const p = a.to.find(i => i.i === w.id);
        if (!p || (p.x === w.x && p.y === w.y && p.w === w.w && p.h === w.h)) return w;
        changed = true; return { ...w, x: p.x, y: p.y, w: p.w, h: p.h };
      });
      return changed ? next : d;
    }
  }
}

export const shownLayout = (draft: Draft, saved: Widget[] | null): Widget[] => draft ?? saved ?? DEFAULT_LAYOUT;
