import { useState } from 'react';
import { useData } from '../data';
import { useMoney } from '../hooks';
import { api } from '../lib/api';
import { amounts, whenText } from '../lib/money';
import { openPlaid } from '../lib/plaidLink';
import type { Bank } from '../lib/types';

const say = (b: Bank) => {
  const when = b.syncedAt ? whenText(b.syncedAt, new Date()) : null;
  if (b.status === 'login') return `Needs your sign-in again${when ? ` · figures from ${when}` : ''}`;
  if (b.status === 'pending') return 'Getting transactions. This can take a few minutes.';
  return `${b.status === 'error' ? 'Could not update · figures from' : 'Updated'} ${when ?? 'never'}`;
};

/** Banks and cards: connect, choose which accounts count, sign in again, disconnect. */
function Banks() {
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

/** Everything Homeboard can connect to besides Google Calendar. */
export function ConnectorsSection() {
  return <Banks />;
}
