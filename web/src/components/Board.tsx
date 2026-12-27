import { useEffect, useRef, useState } from 'react';
import GridLayout, { type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import { COLS, META, readingOrder, ROWS, type Widget } from '../lib/widgets';
import { useMedia } from '../lib/router';
import { RENDER } from '../widgets/registry';

interface Props { layout: Widget[]; editing: boolean; onChange: (l: Widget[]) => void; onRemove: (id: string) => void }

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
export function Board({ layout, editing, onChange }: Props) {
  const stacked = useMedia('(max-width: 1100px)');
  const { ref, size } = useSize();
  const cell = (w: Widget) => { const Body = RENDER[w.type]; return <Body widget={w} />; };

  if (stacked) return <main className="wl-board wl-stacked" ref={ref}>{readingOrder(layout).map(w => <div className={`wl-cell wl-cell-${w.type}`} key={w.id}>{cell(w)}</div>)}</main>;

  const gap = size && size.h < 760 ? 12 : 16;
  const rowHeight = size ? Math.max(40, Math.floor(((size.h - gap * (ROWS - 1)) / ROWS) * 10) / 10) : 60;
  const place = (l: Layout) => onChange(layout.map(w => { const p = l.find(i => i.i === w.id); return p ? { ...w, x: p.x, y: p.y, w: p.w, h: p.h } : w; }));
  return (
    <main className="wl-board" ref={ref}>
      {size && (
        <GridLayout width={size.w} layout={layout.map(w => ({ i: w.id, x: w.x, y: w.y, w: w.w, h: w.h, minW: META[w.type].minW, minH: META[w.type].minH }))}
          gridConfig={{ cols: COLS, rowHeight, margin: [gap, gap], containerPadding: [0, 0] }}
          dragConfig={{ enabled: editing, cancel: '.wl-x' }} resizeConfig={{ enabled: editing, handles: ['se'] }}
          onDragStop={place} onResizeStop={place}>
          {layout.map(w => <div className="wl-cell" key={w.id}>{cell(w)}</div>)}
        </GridLayout>
      )}
    </main>
  );
}
