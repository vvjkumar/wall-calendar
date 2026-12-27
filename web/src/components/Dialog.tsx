import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props { open: boolean; title: string; sub?: string; wide?: boolean; onClose: () => void; children: ReactNode; foot?: ReactNode }

/** Drawn at the end of the page: inside a widget, the grid's transform would trap it in the widget's box. */
export function Dialog({ open, title, sub, wide, onClose, children, foot }: Props) {
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <>
      <div className="scrim" style={{ opacity: 1 }} onClick={onClose} />
      <div className={`dialog${wide ? ' wide' : ''}`} data-open role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-head">
          <div><h3 className="h3">{title}</h3>{sub && <p className="muted small">{sub}</p>}</div>
          <button className="icon-btn sm" type="button" aria-label="Close" onClick={onClose}><i className="ri-close-line" aria-hidden="true" /></button>
        </div>
        {children}
        {foot && <div className="dialog-foot">{foot}</div>}
      </div>
    </>, document.body,
  );
}

export interface ToastMsg { id: number; title: string; desc?: string; icon?: string }
export function Toasts({ items }: { items: ToastMsg[] }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map(t => (
        <div className="toast" key={t.id}><i className={t.icon || 'ri-checkbox-circle-line'} aria-hidden="true" /><div className="toast-body"><strong>{t.title}</strong>{t.desc && <span>{t.desc}</span>}</div></div>
      ))}
    </div>
  );
}
