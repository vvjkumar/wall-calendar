import { useEffect, useState } from 'react';

/** A tiny router: the path is the page. */
export function useRoute() {
  const [path, set] = useState(location.pathname);
  useEffect(() => { const f = () => set(location.pathname); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  return path;
}
export function go(path: string) {
  if (path === location.pathname) return;
  history.pushState(null, '', path);
  dispatchEvent(new PopStateEvent('popstate'));
}
export function useMedia(query: string) {
  const [on, set] = useState(() => matchMedia(query).matches);
  useEffect(() => { const m = matchMedia(query), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [query]);
  return on;
}
/** Below this width the wall's widgets stack in one column and cannot be arranged. */
export const STACKED = '(max-width: 1100px)';
