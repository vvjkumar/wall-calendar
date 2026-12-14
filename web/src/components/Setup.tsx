import { useEffect, useState } from 'react';
import { Dialog } from './Dialog';
import { api } from '../lib/api';
import type { AppState, CalendarInfo, Place, Settings } from '../lib/types';

export type ThemePref = 'light' | 'dark' | 'auto';

interface Props {
  open: boolean; onClose: () => void; state: AppState;
  onSettings: (patch: Partial<Settings>) => void; onReload: () => void;
  theme: ThemePref; onTheme: (t: ThemePref) => void; toast: (title: string, desc?: string, icon?: string) => void;
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="wl-seg" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

export function Setup({ open, onClose, state, onSettings, onReload, theme, onTheme, toast }: Props) {
  const { google, settings } = state;
  const [cals, setCals] = useState<CalendarInfo[]>([]);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Place[]>([]);
  const native = (() => { try { return !!localStorage.getItem('hb-native'); } catch { return false; } })();
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

  useEffect(() => {
    if (!open || !google.connected) return;
    api.get<CalendarInfo[]>('/api/calendars').then(setCals).catch(() => toast('Could not load your calendars', 'Check the connection and try again.', 'ri-error-warning-line'));
  }, [open, google.connected]);

  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return; }
    const t = setTimeout(() => { api.get<Place[]>(`/api/geocode?q=${encodeURIComponent(q.trim())}`).then(setFound).catch(() => setFound([])); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const chosen = (id: string) => settings.calendarIds.includes(id) || (id === cals.find(c => c.primary)?.id && settings.calendarIds.includes('primary'));
  const toggleCal = (c: CalendarInfo) => {
    const cur = settings.calendarIds.map(x => (x === 'primary' ? cals.find(k => k.primary)?.id ?? x : x));
    const next = cur.includes(c.id) ? cur.filter(x => x !== c.id) : [...cur, c.id];
    onSettings({ calendarIds: next.length ? next : cur });
  };
  const here = () => {
    if (!navigator.geolocation) return toast('This screen cannot share its location', 'Search for a city instead.', 'ri-map-pin-line');
    navigator.geolocation.getCurrentPosition(
      p => { onSettings({ place: { name: 'This screen', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) } }); toast('Location set', 'Using this screen’s location.', 'ri-map-pin-line'); },
      () => toast('Location was not shared', 'Search for a city instead.', 'ri-map-pin-line'),
    );
  };

  return (
    <Dialog open={open} wide title="Set up your wall" sub="Sign in, choose calendars, set the weather." onClose={onClose}
      foot={<button className="btn primary" type="button" onClick={onClose}>Done</button>}>
      <div className="wl-setup">
        <section className="card feature pad-lg wl-google">
          <div>
            <span className="eyebrow">Step 1</span>
            <h2 className="h2" style={{ marginTop: 4 }}>{google.connected ? 'Google Calendar is connected' : 'Sign in with Google'}</h2>
            <p className="lede" style={{ marginTop: 6 }}>
              {google.connected ? `Signed in as ${google.email ?? 'your Google account'}. Events appear on the wall within a few minutes of changing them.`
                : !google.configured ? 'Add your Google credentials to the .env file on the server, then restart. The README has the five steps.'
                : !local ? 'Google only allows sign-in from this computer or an https address. Open the wall’s address as http://localhost on the machine running it, or set BASE_URL to an https address.'
                : 'Homeboard reads your calendar to fill the week. It never changes it.'}
            </p>
          </div>
          {google.connected
            ? <button className="btn secondary" type="button" onClick={async () => { await api.post('/auth/google/disconnect'); onReload(); toast('Google disconnected'); }}>Disconnect</button>
            : <a className={`btn primary lg${google.configured ? '' : ' is-off'}`} href={google.configured ? '/auth/google' : undefined} aria-disabled={!google.configured}><i className="ri-google-fill" aria-hidden="true" />Continue with Google</a>}
        </section>

        <section className="card pad-lg">
          <div><span className="eyebrow">Step 2</span><h2 className="h3" style={{ marginTop: 2 }}>Calendars to show</h2></div>
          {!google.connected ? <p className="muted">Connect Google first and your calendars appear here.</p> : (
            <div className="stack" style={{ gap: 8 }}>
              {cals.map(c => (
                <div className="wl-line" key={c.id}>
                  <span className="wl-key" style={{ background: c.color }} aria-hidden="true" />
                  <div className="grow"><b>{c.name}</b>{c.primary && <small>Your main calendar</small>}</div>
                  <label className="switch"><input type="checkbox" checked={chosen(c.id)} onChange={() => toggleCal(c)} aria-label={`Show ${c.name}`} /><span className="track" /></label>
                </div>
              ))}
              {!cals.length && <p className="muted">Loading your calendars…</p>}
            </div>
          )}
        </section>

        <section className="card pad-lg">
          <div><span className="eyebrow">Step 3</span><h2 className="h3" style={{ marginTop: 2 }}>Weather</h2></div>
          <div className="wl-line"><i className="ri-map-pin-line" aria-hidden="true" /><div className="grow"><b>{settings.place?.name ?? 'No city yet'}</b><small>{settings.place ? 'Forecast for this place' : 'Search below, or use this screen'}</small></div><button className="btn secondary sm" type="button" onClick={here}>Use this screen</button></div>
          <label className="field"><span className="label">Search for a city</span><input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Start typing a city" /></label>
          {found.length > 0 && (
            <div className="stack" style={{ gap: 6 }}>
              {found.map(p => <button key={`${p.lat},${p.lon}`} className="wl-pick" type="button" onClick={() => { onSettings({ place: p }); setQ(''); setFound([]); toast('Weather set', p.name, 'ri-map-pin-line'); }}>{p.name}</button>)}
            </div>
          )}
          <div className="row between"><b>Temperature</b><Seg label="Temperature unit" value={settings.units} options={[['f', '°F'], ['c', '°C']]} onChange={units => onSettings({ units })} /></div>
        </section>

        <section className="card pad-lg">
          <div><span className="eyebrow">Display</span><h2 className="h3" style={{ marginTop: 2 }}>Look</h2></div>
          <div className="row between"><b>Theme</b><Seg label="Theme" value={theme} options={[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']]} onChange={onTheme} /></div>
          <p className="small muted">Auto follows the tablet&rsquo;s own light or dark setting.</p>
          {native && (
            <div className="wl-line"><i className="ri-server-line" aria-hidden="true" /><div className="grow"><b>Server address</b><small>{location.host}</small></div><button className="btn secondary sm" type="button" onClick={() => { location.href = 'http://localhost/?change=1'; }}>Change</button></div>
          )}
        </section>
      </div>
    </Dialog>
  );
}
