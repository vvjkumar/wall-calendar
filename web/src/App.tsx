import { useEffect, useState } from 'react';
import { api } from './lib/api';
import { go, useMedia, useRoute } from './lib/router';
import { useInterval, useKiosk } from './hooks';
import { DataProvider } from './data';
import type { Me } from './lib/types';
import Wall from './Wall';
import Phone from './Phone';
import { Login } from './components/Login';
import { ListsPage } from './components/ListsPage';
import { ConnectBank } from './components/ConnectBank';
import { SetupPage, type ThemePref } from './components/Setup';

function applyTheme(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'night' : 'dawn';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}
const readTheme = (): ThemePref => { try { return (localStorage.getItem('hb-theme') as ThemePref) || 'light'; } catch { return 'light'; } };

/** Chooses what to show: sign-in, the wall, or the phone app, plus the full-page views. */
export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [theme, setThemePref] = useState<ThemePref>(readTheme);
  const phone = useMedia('(max-width: 760px)');
  useEffect(() => { applyTheme(theme); }, [theme]);
  const setTheme = (t: ThemePref) => { try { localStorage.setItem('hb-theme', t); } catch { /* private mode */ } setThemePref(t); };
  const [down, setDown] = useState(false);
  useEffect(() => {
    let dead = false, tries = 0;
    const load = () => api.get<Me>('/api/me').then(m => { if (!dead) { setDown(false); setMe(m); } }).catch(() => {
      if (dead) return;
      if (++tries < 4) setTimeout(load, 1500 * tries); else setDown(true);
    });
    load();
    return () => { dead = true; };
  }, []);

  if (!me && down) return <div className="boot">Can&rsquo;t reach Homeboard right now. <button className="btn secondary" type="button" onClick={() => location.reload()}>Try again</button></div>;
  if (!me) return <div className="boot">Loading…</div>;
  if (!me.authenticated) return <Login me={me} />;
  return <DataProvider me={me}><Shell display={me.kind === 'display'} phone={phone} theme={theme} setTheme={setTheme} /></DataProvider>;
}

function Shell({ display, phone, theme, setTheme }: { display: boolean; phone: boolean; theme: ThemePref; setTheme: (t: ThemePref) => void }) {
  const route = useRoute();
  useKiosk();
  // A wall that was left on another page comes back home after two quiet minutes. Someone setting up on their own computer is left alone:
  // they may be typing at the bank's sign-in, or copying the car token, which is shown once.
  const [seen, setSeen] = useState(Date.now());
  useEffect(() => { const f = () => setSeen(Date.now()); addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f); }, []);
  useInterval(() => { if (!phone && route !== '/' && (display || (route !== '/connect-bank' && route !== '/setup')) && Date.now() - seen > 120_000) go('/'); }, 15_000);

  if (route === '/connect-bank') return <ConnectBank />;
  if (route === '/setup') return <SetupPage theme={theme} onTheme={setTheme} compact={phone} />;
  if (phone) return <Phone theme={theme} onTheme={setTheme} />;
  if (route === '/lists') return <ListsPage compact={false} />;
  return <Wall />;
}
