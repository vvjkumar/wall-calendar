import { useEffect, useRef, useState } from 'react';
import { Avatar } from './People';
import { PhotoEdit } from './PhotoEdit';
import { Banks, Tesla } from './Connectors';
import { api } from '../lib/api';
import { go } from '../lib/router';
import { photoToAvatar } from '../lib/image';
import { useData, type PersonInput } from '../data';
import type { Device, Person, Place } from '../lib/types';

export type ThemePref = 'light' | 'dark' | 'auto';

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div className="wl-seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}

/** A person's photo, name, role and optional Google address. Tap the photo to change it. */
function PersonCard({ p }: { p: Person }) {
  const { updatePerson, deletePerson, me, people } = useData();
  const [name, setName] = useState(p.name), [email, setEmail] = useState(p.email ?? '');
  return (
    <div className="su-person">
      <div className="su-ph"><PhotoEdit person={p} size={64} />{p.avatar && <button className="su-rm" type="button" onClick={() => updatePerson(p.id, { avatar: null })}>Remove photo</button>}</div>
      <div className="su-fields">
        <input className="input" value={name} aria-label="Name" onChange={e => setName(e.target.value)} onBlur={() => name.trim() && name !== p.name && updatePerson(p.id, { name: name.trim() })} />
        {me.kind === 'person' && <input className="input" value={email} aria-label="Google email (optional)" placeholder="Google email (optional)" inputMode="email" autoCapitalize="off" onChange={e => setEmail(e.target.value)} onBlur={() => email !== (p.email ?? '') && updatePerson(p.id, { email })} />}
        <div className="row between">
          <Seg label="Role" value={p.role} options={[['adult', 'Adult'], ['child', 'Child']]} onChange={role => updatePerson(p.id, { role })} />
          {me.kind === 'person' && people.length > 1 && <button className="btn ghost sm danger-text" type="button" onClick={() => { if (confirm(`Remove ${p.name}? Their tasks stay, unassigned.`)) deletePerson(p.id); }}><i className="ri-delete-bin-line" aria-hidden="true" />Remove</button>}
        </div>
      </div>
    </div>
  );
}

function AddPerson() {
  const { addPerson, toast, me } = useData();
  const [name, setName] = useState(''), [role, setRole] = useState<'adult' | 'child'>('adult'), [avatar, setAvatar] = useState<string | null>(null), [email, setEmail] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const submit = async () => {
    if (!name.trim()) return toast('Add a name first', undefined, 'ri-information-line');
    const p: PersonInput = { name: name.trim(), role, avatar, email: email.trim() };
    await addPerson(p); setName(''); setAvatar(null); setEmail(''); toast(`${p.name} joined the family`, undefined, 'ri-user-add-line');
  };
  return (
    <div className="su-person su-new">
      <button className="su-photo" type="button" aria-label="Add a photo" onClick={() => file.current?.click()}>
        {avatar ? <img className="pav" style={{ width: 64, height: 64 }} src={avatar} alt="" /> : <span className="pav pav-all" style={{ width: 64, height: 64 }}><i className="ri-user-add-line" aria-hidden="true" /></span>}
        <span className="su-cam"><i className="ri-camera-line" aria-hidden="true" /></span>
      </button>
      <input ref={file} type="file" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { setAvatar(await photoToAvatar(f)); } catch { toast('Could not use that photo'); } }} />
      <form className="su-fields" onSubmit={e => { e.preventDefault(); submit(); }}>
        <input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Name" aria-label="New person's name" />
        {me.kind === 'person' && <input className="input" value={email} onChange={e => setEmail(e.target.value)} placeholder="Google email (optional)" inputMode="email" autoCapitalize="off" aria-label="Google email" />}
        <div className="row between"><Seg label="Role" value={role} options={[['adult', 'Adult'], ['child', 'Child']]} onChange={setRole} /><button className="btn primary sm" type="submit"><i className="ri-add-line" aria-hidden="true" />Add</button></div>
      </form>
    </div>
  );
}

function Pairing() {
  const { toast, me } = useData();
  const [code, setCode] = useState(''), [name, setName] = useState('Kitchen wall');
  const [devices, setDevices] = useState<Device[]>([]);
  const load = () => api.get<Device[]>('/api/devices').then(setDevices).catch(() => setDevices([]));
  useEffect(() => { if (me.kind === 'person') load(); }, [me.kind]);
  if (me.kind !== 'person') return null;
  const approve = async () => {
    try { await api.post('/api/pair/approve', { code: code.replace(/\D/g, ''), name }); toast('Display connected', 'It will appear on the wall in a moment.', 'ri-tv-2-line'); setCode(''); load(); }
    catch { toast('That code did not work', 'Check the number on the wall screen. Codes last 10 minutes.', 'ri-error-warning-line'); }
  };
  return (
    <section className="card pad-lg su-card" id="displays">
      <div><span className="eyebrow">Displays</span><h2 className="h3">Connect a wall display</h2></div>
      <p className="muted">Open Homeboard on the display and choose &ldquo;This is the wall display&rdquo;. It shows a 6-digit code. Type it here.</p>
      <div className="su-pair">
        <input className="input su-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="000000" aria-label="Code on the display" />
        <input className="input" value={name} onChange={e => setName(e.target.value)} aria-label="Display name" />
        <button className="btn primary" type="button" disabled={code.length !== 6} onClick={approve}>Connect</button>
      </div>
      {devices.map(d => (
        <div className="wl-line" key={d.id}><i className="ri-tv-2-line" aria-hidden="true" /><div className="grow"><b>{d.name}</b><small>{d.last_seen ? `Last seen ${new Date(d.last_seen).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Not seen yet'}</small></div>
          <button className="btn ghost sm danger-text" type="button" onClick={async () => { await api.del(`/api/devices/${d.id}`); load(); }}>Remove</button></div>
      ))}
    </section>
  );
}

/** Onboarding and settings in one scrolling page: family, calendars, weather, displays, look. */
export function SetupPage({ theme, onTheme, compact }: { theme: ThemePref; onTheme: (t: ThemePref) => void; compact: boolean }) {
  const { state, people, me, saveSettings, setCalendar, reload, toast } = useData();
  const { settings, calendars, accounts, google } = state;
  const [q, setQ] = useState(''); const [found, setFound] = useState<Place[]>([]);
  const welcome = people.length === 0;
  const justConnected = new URLSearchParams(location.search).get('calendars') === 'connected';

  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return; }
    const t = setTimeout(() => { api.get<Place[]>(`/api/geocode?q=${encodeURIComponent(q.trim())}`).then(setFound).catch(() => setFound([])); }, 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => { if (justConnected) { toast('Google Calendar connected', 'Choose which calendars to show.', 'ri-google-fill'); history.replaceState(null, '', '/setup'); reload(); } }, []);

  const here = () => {
    if (!navigator.geolocation) return toast('This device cannot share its location', 'Search for a city instead.', 'ri-map-pin-line');
    navigator.geolocation.getCurrentPosition(
      p => { saveSettings({ place: { name: 'My location', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) } }); toast('Location set', undefined, 'ri-map-pin-line'); },
      () => toast('Location was not shared', 'Search for a city instead.', 'ri-map-pin-line'),
    );
  };

  return (
    <div className="page">
      <header className="page-top">
        <button className="icon-btn" type="button" aria-label="Back" onClick={() => go('/')}><i className="ri-arrow-left-line" aria-hidden="true" /></button>
        <h1 className="h3">{welcome ? 'Welcome to Homeboard' : 'Set up'}</h1>
        <span className="grow" />
        <button className="btn primary sm" type="button" onClick={() => go('/')}>Done</button>
      </header>
      <div className={`page-body su-grid${compact ? ' one' : ''}`}>
        {welcome && (
          <section className="card feature pad-lg su-wide">
            <span className="eyebrow">Let&rsquo;s start</span>
            <h2 className="h2">Who lives here?</h2>
            <p className="lede">Add everyone in the household. Tasks, groceries and calendars can then be given to one person, a few, or everyone.</p>
          </section>
        )}
        <section className="card pad-lg su-card">
          <div><span className="eyebrow">Family</span><h2 className="h3">Who lives here</h2></div>
          {people.map(p => <PersonCard key={p.id} p={p} />)}
          <AddPerson />
          <p className="small muted">{me.kind === 'person' ? 'A Google email lets that person sign in on their own phone.' : 'To let someone sign in on their own phone, add their Google email from a phone or computer that is signed in.'}</p>
        </section>

        <div className="su-wide su-sec"><h2 className="h2">Connectors</h2><p className="muted">What Homeboard brings together on the wall.</p></div>
        <div className="su-col">
          <section className="card pad-lg su-card">
            <div><span className="eyebrow">Google Calendar</span><h2 className="h3">Calendars on the wall</h2></div>
            {accounts.map(a => (
              <div key={a.id} className="su-acct">
                <div className="wl-line"><i className="ri-google-fill" aria-hidden="true" /><div className="grow"><b>{a.email}</b><small>{calendars.filter(c => c.accountId === a.id && c.enabled).length} showing &middot; {a.canWrite ? 'can add events' : 'read only'}{!a.canWrite && me.kind === 'person' && <> &middot; <a href="/auth/google?mode=calendar">Allow adding events</a></>}</small></div>
                  {me.kind === 'person' && <>
                    <button className="icon-btn sm" type="button" aria-label={`Refresh ${a.email}`} onClick={async () => { await api.post(`/api/accounts/${a.id}/sync`); reload(); toast('Calendars refreshed'); }}><i className="ri-refresh-line" aria-hidden="true" /></button>
                    <button className="btn ghost sm danger-text" type="button" onClick={async () => { if (confirm(`Disconnect ${a.email}?`)) { await api.del(`/api/accounts/${a.id}`); reload(); } }}>Disconnect</button></>}
                </div>
                {calendars.filter(c => c.accountId === a.id).map(c => (
                  <div key={c.id} className="su-cal">
                    <span className="wl-key" style={{ background: c.color ?? undefined }} aria-hidden="true" />
                    <b className="grow">{c.name}</b>
                    <select className="su-select" aria-label={`Whose is ${c.name}?`} value={c.personId ?? ''} onChange={e => setCalendar(c.id, { personId: e.target.value || null })}>
                      <option value="">Everyone</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <label className="switch"><input type="checkbox" checked={c.enabled} onChange={e => setCalendar(c.id, { enabled: e.target.checked })} aria-label={`Show ${c.name}`} /><span className="track" /></label>
                  </div>
                ))}
              </div>
            ))}
            {!accounts.length && <p className="muted">{state.demo ? 'Demo mode shows a made-up week. ' : ''}Connect a Google account to see its calendars on the wall. You can connect several, for example one per adult.</p>}
            {me.kind === 'person' && (google.configured
              ? <a className="btn secondary" href="/auth/google?mode=calendar"><i className="ri-google-fill" aria-hidden="true" />{accounts.length ? 'Connect another Google account' : 'Connect Google Calendar'}</a>
              : <p className="small muted">Google is not set up on the server yet. See the README, &ldquo;Connect Google&rdquo;.</p>)}
            {me.kind === 'display' && <p className="small muted">Connect calendars from a phone or computer signed in with Google.</p>}
          </section>

          <Tesla />
        </div>
        <Banks />

        <div className="su-wide su-sec"><h2 className="h2">This home</h2></div>
        <section className="card pad-lg su-card">
          <div><span className="eyebrow">Weather</span><h2 className="h3">Where are you?</h2></div>
          <div className="wl-line"><i className="ri-map-pin-line" aria-hidden="true" /><div className="grow"><b>{settings.place?.name ?? 'No city yet'}</b><small>{settings.place ? 'Forecast for this place' : 'Search below'}</small></div><button className="btn secondary sm" type="button" onClick={here}>Use my location</button></div>
          <label className="field"><span className="label">Search for a city</span><input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Start typing a city" /></label>
          {found.map(p => <button key={`${p.lat},${p.lon}`} className="wl-pick" type="button" onClick={() => { saveSettings({ place: p }); setQ(''); setFound([]); toast('Weather set', p.name, 'ri-map-pin-line'); }}>{p.name}</button>)}
          <div className="row between"><b>Temperature</b><Seg label="Temperature unit" value={settings.units} options={[['f', '°F'], ['c', '°C']]} onChange={units => saveSettings({ units })} /></div>
        </section>

        <Pairing />

        <section className="card pad-lg su-card">
          <div><span className="eyebrow">This screen</span><h2 className="h3">Look</h2></div>
          <div className="row between"><b>Theme</b><Seg label="Theme" value={theme} options={[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']]} onChange={onTheme} /></div>
          {localStorage.getItem('hb-native') && <div className="wl-line"><i className="ri-server-line" aria-hidden="true" /><div className="grow"><b>Server address</b><small>{location.host}</small></div><button className="btn secondary sm" type="button" onClick={() => { location.href = 'http://localhost/?change=1'; }}>Change</button></div>}
          {!me.demo && <button className="btn ghost danger-text" type="button" onClick={async () => { await api.post('/auth/logout'); location.href = '/'; }}><i className="ri-logout-box-line" aria-hidden="true" />{me.kind === 'display' ? 'Disconnect this display' : 'Sign out'}</button>}
        </section>
      </div>
    </div>
  );
}
