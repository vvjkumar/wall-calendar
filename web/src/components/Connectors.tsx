import { useState } from 'react';
import { useData } from '../data';
import { useCars, useEnergy, useMoney } from '../hooks';
import { api } from '../lib/api';
import { carStatus, rangeText } from '../lib/car';
import { batteryStatus } from '../lib/energy';
import { amounts, whenText } from '../lib/money';
import { openPlaid } from '../lib/plaidLink';
import type { Bank } from '../lib/types';

const say = (b: Bank) => {
  const when = b.syncedAt ? whenText(b.syncedAt, new Date()) : null;
  if (b.status === 'login') return `Needs your sign-in again${when ? ` · figures from ${when}` : ''}`;
  if (b.status === 'pending') return 'Getting transactions. This can take a few minutes.';
  return `${b.status === 'error' ? 'Could not update · figures from' : 'Bank data from'} ${when ?? 'never'}`;
};

/** Banks and cards: connect, choose which accounts count, sign in again, disconnect. */
export function Banks() {
  const { me, toast } = useData();
  const { money, reload } = useMoney(true);
  const [busy, setBusy] = useState(false);
  const person = me.kind === 'person';
  const run = async (what: () => Promise<unknown>, failed: string) => {
    setBusy(true);
    try { await what(); } catch (e) { toast(failed, (e as Error).message, 'ri-error-warning-line'); } finally { await reload(); setBusy(false); }
  };
  const link = (itemId?: string) => run(async () => {
    const r = await openPlaid({ itemId });
    if (r !== 'closed') toast(r === 'connected' ? 'Bank connected' : 'Signed in again', r === 'connected' ? 'Now add a money widget to the wall.' : undefined, 'ri-bank-line');
  }, 'The bank did not connect');

  return (
    <section className="card pad-lg su-card" id="banks">
      <div><span className="eyebrow">Plaid</span><h2 className="h3">Banks and cards</h2></div>
      {!money ? <p className="muted">Loading…</p> : money.banks.map(b => (
        <div className="su-acct" key={b.id}>
          <div className="wl-line"><i className="ri-bank-line" aria-hidden="true" /><div className="grow"><b>{b.name}</b><small>{say(b)}</small></div>
            {person && !me.demo && <>
              {b.status === 'login'
                ? <button className="btn primary sm" type="button" disabled={busy} onClick={() => link(b.id)}>Sign in again</button>
                : <button className="icon-btn sm" type="button" disabled={busy} aria-label={`Refresh ${b.name}`} onClick={() => run(() => api.post(`/api/plaid/items/${b.id}/sync`), 'Could not refresh')}><i className="ri-refresh-line" aria-hidden="true" /></button>}
              <button className="btn ghost sm danger-text" type="button" disabled={busy} onClick={() => { if (confirm(`Disconnect ${b.name}? Its accounts leave the wall. On Plaid's free plan, its place is not given back.`)) run(() => api.del(`/api/plaid/items/${b.id}`), 'Could not disconnect'); }}>Disconnect</button></>}
          </div>
          {money.accounts.filter(a => a.bankId === b.id).map(a => (
            <div className="su-cal" key={a.id}>
              <span className="grow"><b>{a.name}</b><small className="muted">{a.mask ? ` ··${a.mask}` : ''}{person && a.balance ? ` · ${amounts([a.balance])}` : ''}{a.duplicate ? ' · Possible duplicate' : ''}</small></span>
              <label className="su-count"><span>Count</span><span className="switch"><input type="checkbox" checked={a.counted} disabled={!person || me.demo || busy} aria-label={`Count ${a.name} ${a.mask ?? ''}`} onChange={e => { const counted = e.target.checked; run(() => api.patch(`/api/plaid/accounts/${a.id}`, { counted }), 'Could not save that'); }} /><span className="track" /></span></label>
            </div>
          ))}
        </div>
      ))}
      {money && !money.banks.length && <p className="muted">Connect a bank or card to show your balance and what you have spent this month.</p>}
      {person && me.demo && <p className="small muted">Demo mode shows made-up accounts.</p>}
      {person && !me.demo && money && (money.configured ? (
        <>
          <p className="small muted">Plaid&rsquo;s free plan allows 10 bank logins in total. Disconnecting one does not free its place.</p>
          {matchMedia('(display-mode: standalone)').matches && <p className="small muted">Some banks can only finish signing in from the browser. If yours does not come back here, open Homeboard in the browser instead of from the Home Screen.</p>}
          <button className="btn secondary" type="button" disabled={busy} onClick={() => link()}><i className="ri-bank-card-line" aria-hidden="true" />{money.banks.length ? 'Connect another bank or card' : 'Connect a bank or card'}</button>
        </>
      ) : <p className="small muted">Plaid is not set up on the server yet. See the README, &ldquo;Banks and cards&rdquo;.</p>)}
      {me.kind === 'display' && <p className="small muted">Connect banks from a phone or computer signed in with Google.</p>}
    </section>
  );
}

/** One battery: what it is, what it is doing, and how full it is. */
function Battery({ icon, name, level, say }: { icon: string; name: string; level: number | null; say: string }) {
  return (
    <div className="su-bat">
      <i className={icon} aria-hidden="true" />
      <div className="grow"><b>{name}</b>{say && <small>{say}</small>}</div>
      <strong>{level === null ? '–' : `${level}%`}</strong>
      <div className="car-bar" aria-hidden="true"><i style={{ width: `${level ?? 0}%` }} /></div>
    </div>
  );
}

/** The car and home battery, through TeslaMate running at home. The token is shown once; Homeboard keeps only its fingerprint. */
export function Tesla() {
  const { me, toast, state: { settings: { units } } } = useData();
  const { cars, reload } = useCars(true);
  const { energy } = useEnergy(true);
  const [token, setToken] = useState('');
  const person = me.kind === 'person' && !me.demo;
  const lines = `HOMEBOARD_URL=${location.origin}\nHOMEBOARD_TOKEN=${token}`;
  const create = async () => {
    try { setToken((await api.post<{ token: string }>('/api/cars/token')).token); reload(); } catch (e) { toast('Could not create a token', (e as Error).message, 'ri-error-warning-line'); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(lines); toast('Copied', undefined, 'ri-file-copy-line'); } catch { toast('Could not copy', 'Select the text and copy it instead.', 'ri-error-warning-line'); }
  };
  const disconnect = async () => {
    if (!confirm('Disconnect the car and home battery? The helper at home stops being able to report.')) return;
    try { await api.del('/api/cars/token'); setToken(''); } catch (e) { toast('Could not disconnect', (e as Error).message, 'ri-error-warning-line'); }
    reload();
  };
  const now = new Date(), home = energy?.home;
  const heard = [...(cars?.cars ?? []), ...(home ? [home] : [])].map(r => r.receivedAt).sort((a, b) => +new Date(b) - +new Date(a))[0];
  return (
    <section className="card pad-lg su-card" id="tesla">
      <div><span className="eyebrow">TeslaMate</span><h2 className="h3">Tesla car and home battery</h2></div>
      {!cars ? <p className="muted">Loading…</p> : !heard && (
        <p className="muted">{cars.connected ? 'Waiting for the first reading from home.' : 'Show your car and Powerwall on the wall. TeslaMate runs on a computer at home, and a small helper beside it sends the readings here.'}</p>
      )}
      {heard && (
        <div className="su-bats">
          {cars?.cars.map(c => <Battery key={c.id} icon="ri-car-line" name={c.name} level={c.battery} say={[carStatus(c, now), rangeText(c.rangeKm, units)].filter(Boolean).join(' · ')} />)}
          {home && <Battery icon="ri-battery-2-charge-line" name="Home battery" level={Math.round(home.battery)} say={batteryStatus(home, now)} />}
        </div>
      )}
      {token && (
        <div className="su-token">
          <div><b>Add this to teslamate/.env</b><p className="small muted">On the computer at home. The token is only shown now.</p></div>
          <pre>{lines}</pre>
          <button className="btn primary sm" type="button" onClick={copy}><i className="ri-file-copy-line" aria-hidden="true" />Copy both lines</button>
        </div>
      )}
      {person && cars && !cars.connected && !token && <button className="btn secondary su-start" type="button" onClick={create}><i className="ri-key-2-line" aria-hidden="true" />Create a token</button>}
      {(heard || (person && cars?.connected)) && (
        <div className="su-foot">
          <p className="small muted">{heard && `Last heard from home ${whenText(heard, now)}`}</p>
          {person && cars?.connected && <div className="row">
            <button className="btn ghost sm" type="button" onClick={() => { if (confirm('Replace the token? The old one stops working at once.')) create(); }}>Replace token</button>
            <button className="btn ghost sm danger-text" type="button" onClick={disconnect}>Disconnect</button>
          </div>}
        </div>
      )}
      {person && !heard && <p className="small muted">The steps are in teslamate/README.md in the project.</p>}
      {me.demo && <p className="small muted">Demo mode shows a made-up car and battery.</p>}
      {me.kind === 'display' && <p className="small muted">Connect or disconnect from a phone or computer signed in with Google.</p>}
    </section>
  );
}
