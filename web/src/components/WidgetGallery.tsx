import { Dialog } from './Dialog';
import { META, TYPES, type Widget, type WidgetType } from '../lib/widgets';

/** Every widget there is, to add to the wall. */
export function WidgetGallery({ open, layout, onAdd, onClose }: { open: boolean; layout: Widget[]; onAdd: (t: WidgetType) => void; onClose: () => void }) {
  return (
    <Dialog open={open} title="Add a widget" sub="It appears at the bottom of the wall. Drag it where you like." onClose={onClose}>
      <div className="wg-list">
        {TYPES.map(t => {
          const m = META[t], used = m.single && layout.some(w => w.type === t);
          return (
            <button key={t} type="button" className="wg-item" disabled={used} onClick={() => onAdd(t)}>
              <i className={m.icon} aria-hidden="true" /><span><b>{m.name}</b><small>{m.about}</small></span>
              {used ? <em>On the wall</em> : <i className="ri-add-line" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
