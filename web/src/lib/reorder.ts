import { useCallback, useRef, useState, type KeyboardEvent as RKeyEvent, type PointerEvent as RPointerEvent } from 'react';
import { useData } from '../data';
import type { Item, Tag } from './types';

/** Tasks are kept in the order the household chose: a number per task, and a drop lands between its neighbours' numbers. */
export const byPos = (a: Item, b: Item) => (a.pos ?? 0) - (b.pos ?? 0) || a.createdAt.localeCompare(b.createdAt);

export interface Drop { tag: Tag; before: string | null }

/**
 * Drag a task by its grip to reorder it, or to move it to another list (Today, This week, Backlog).
 * Rows carry data-task="id", each list data-group="tag". Pointer based, so it works with a finger on the wall and on the phone.
 * The grip also answers the arrow keys.
 */
export function useReorder() {
  const { state, updateTask } = useData();
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const tasks = useRef(state.tasks); tasks.current = state.tasks;
  const cleanup = useRef<(() => void) | null>(null);

  const openIn = (tag: Tag, skip: string) => tasks.current.filter(t => t.tag === tag && !t.done && t.id !== skip).sort(byPos);
  const place = useCallback((id: string, d: Drop) => {
    const list = openIn(d.tag, id);
    const i = d.before ? list.findIndex(t => t.id === d.before) : -1, at = i < 0 ? list.length : i;
    const prev = list[at - 1]?.pos, next = list[at]?.pos;
    const pos = prev !== undefined && next !== undefined ? (prev + next) / 2 : next !== undefined ? next - 1 : prev !== undefined ? prev + 1 : Date.now() / 1000;
    updateTask(id, { tag: d.tag, pos });
  }, [updateTask]);

  const start = useCallback((e: RPointerEvent<HTMLElement>, task: Item) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const row = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-task]'); if (!row) return;
    cleanup.current?.();
    let scroller: HTMLElement | null = row.parentElement;
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
    const y0 = e.clientY, s0 = scroller?.scrollTop ?? 0;
    let x = e.clientX, y = e.clientY, last: Drop | null = { tag: task.tag, before: null }, raf = 0, speed = 0;
    setDragId(task.id); setDrop(null);
    row.classList.add('is-dragging');

    const hit = () => {
      row.style.transform = `translateY(${y - y0 + ((scroller?.scrollTop ?? 0) - s0)}px)`;
      const group = document.elementsFromPoint(x, y).map(el => el.closest<HTMLElement>('[data-group]')).find(Boolean);
      let next: Drop | null = null;
      if (group) {
        const rows = [...group.querySelectorAll<HTMLElement>('[data-task]')].filter(r => r !== row);
        const after = rows.find(r => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
        next = { tag: group.dataset.group as Tag, before: after?.dataset.task ?? null };
      }
      if (next && (next.tag !== last?.tag || next.before !== last?.before)) { last = next; setDrop(next); }
    };
    const loop = () => { if (scroller && speed) { scroller.scrollTop += speed; hit(); } raf = requestAnimationFrame(loop); };
    const move = (ev: PointerEvent) => {
      x = ev.clientX; y = ev.clientY;
      if (scroller) { const b = scroller.getBoundingClientRect(); speed = y < b.top + 56 ? -Math.ceil((b.top + 56 - y) / 6) : y > b.bottom - 56 ? Math.ceil((y - (b.bottom - 56)) / 6) : 0; }
      hit();
    };
    const finish = (apply: boolean) => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel);
      row.classList.remove('is-dragging'); row.style.transform = '';
      cleanup.current = null; setDragId(null); setDrop(null);
      if (apply && last) place(task.id, last);
    };
    const up = () => finish(true), cancel = () => finish(false);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    cleanup.current = () => finish(false);
    raf = requestAnimationFrame(loop);
    hit();
  }, [place]);

  /** Arrow keys on the grip: one step up or down within the same list. */
  const nudge = useCallback((e: RKeyEvent, task: Item) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const list = tasks.current.filter(t => t.tag === task.tag && !t.done).sort(byPos), i = list.findIndex(t => t.id === task.id);
    if (e.key === 'ArrowUp' && i > 0) place(task.id, { tag: task.tag, before: list[i - 1].id });
    if (e.key === 'ArrowDown' && i < list.length - 1) place(task.id, { tag: task.tag, before: list[i + 2]?.id ?? null });
  }, [place]);

  return { dragId, drop, start, nudge };
}
