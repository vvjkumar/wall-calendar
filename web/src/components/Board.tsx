import { useEffect, useMemo, useRef, useState } from 'react';
import GridLayout, { type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import { COLS, META, readingOrder, ROWS, type Widget, type WidgetConfig } from '../lib/widgets';
import { holdCompactor } from '../lib/hold';
import { useMedia } from '../lib/router';
import { useWall } from '../widgets/context';
import { RENDER } from '../widgets/registry';

interface Props { layout: Widget[]; editing: boolean; onMove: (l: Layout) => void; onRemove: (id: string) => void; onConfig: (id: string, c: WidgetConfig) => void; onAdd: () => void }

const inert = { inert: '' } as object; // React 18 has no `inert` prop; this keeps the keyboard out of widgets being arranged

/** The size inside the board's padding. */
function useSize() {
  const ref = useRef<HTMLElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(ref.current!); return () => ro.disconnect();
  }, []);
  return { ref, size };
}

/** The wall's widgets on a grid that fills the screen. On a small screen they stack instead. */
export function Board({ layout, editing, onMove, onRemove, onConfig, onAdd }: Props) {
  const stacked = useMedia('(max-width: 1100px)');
  const { ref, size } = useSize();
  const cars = useWall().cars.cars?.cars ?? [];
  const held = useRef<string | null>(null), compactor = useMemo(() => holdCompactor(held), []);
  const cell = (w: Widget) => { const Body = RENDER[w.type]; return <Body widget={w} />; };

  if (!layout.length) return (
    <main className="wl-board wl-bare" ref={ref}>
      <div className="wl-empty"><p>Nothing on the wall yet.</p><button className="btn primary" type="button" onClick={onAdd}><i className="ri-add-line" aria-hidden="true" />Add widget</button></div>
    </main>
  );
  if (stacked) return <main className="wl-board wl-stacked" ref={ref}>{readingOrder(layout).map(w => <div className={`wl-cell wl-cell-${w.type}`} key={w.id}>{cell(w)}</div>)}</main>;

  const gap = size && size.h < 760 ? 12 : 16;
  // While arranging, a wall taller than the screen is squeezed to fit, so every widget can be reached without scrolling.
  const rows = editing ? Math.max(ROWS, ...layout.map(w => w.y + w.h)) : ROWS;
  const rowHeight = size ? Math.max(editing ? 16 : 40, Math.floor(((size.h - gap * (rows - 1)) / rows) * 10) / 10) : 60;
  return (
    <main className={`wl-board${editing ? ' editing' : ''}`} ref={ref}>
      {size && (
        <GridLayout width={size.w} layout={layout.map(w => ({ i: w.id, x: w.x, y: w.y, w: w.w, h: w.h, minW: META[w.type].minW, minH: META[w.type].minH }))}
          gridConfig={{ cols: COLS, rowHeight, margin: [gap, gap], containerPadding: [0, 0] }}
          dragConfig={{ enabled: editing, cancel: '.wl-x, .wl-cfg' }} resizeConfig={{ enabled: editing, handles: ['se'] }}
          compactor={compactor}
          onDragStop={onMove} onResizeStart={(_l, item) => { held.current = item?.i ?? null; }} onResizeStop={l => { held.current = null; onMove(l); }} onLayoutChange={l => { if (editing) onMove(l); }}>
          {layout.map(w => (
            <div key={w.id}>
              <div className="wl-cell" {...(editing ? inert : {})}>{cell(w)}</div>
              {editing && <div className="wl-cover">
                <button className="wl-x" type="button" aria-label={`Remove ${META[w.type].name}`} onClick={() => onRemove(w.id)}><i className="ri-close-line" aria-hidden="true" /></button>
                {META[w.type].money && <label className="wl-cfg"><span className="switch"><input type="checkbox" checked={w.config?.masked !== false} onChange={e => onConfig(w.id, { masked: e.target.checked })} /><span className="track" /></span>Hide until tapped</label>}
                {w.type === 'car' && cars.length > 1 && <label className="wl-cfg">Car<select className="su-select" value={w.config?.carId ?? ''} onChange={e => onConfig(w.id, { carId: e.target.value })}><option value="">Choose</option>{cars.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
              </div>}
            </div>
          ))}
        </GridLayout>
      )}
    </main>
  );
}
