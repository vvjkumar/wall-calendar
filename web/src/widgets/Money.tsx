import { useEffect, useState, type ReactNode } from 'react';
import { go } from '../lib/router';
import { amounts, cardsView, spendView, whenText, type CardsView } from '../lib/money';
import type { Widget } from '../lib/widgets';
import type { Money } from '../lib/types';
import { useWall } from './context';

const SHOWN_MS = 60_000;

/** Dots until tapped, then the figures for a minute. */
function useMask(masked: boolean) {
  const [shown, setShown] = useState(false);
  useEffect(() => { if (!shown) return; const t = setTimeout(() => setShown(false), SHOWN_MS); return () => clearTimeout(t); }, [shown]);
  return { hidden: masked && !shown, show: () => setShown(true), hide: () => setShown(false) };
}

function MoneyCard({ widget, title, icon, children }: { widget: Widget; title: string; icon: string; children: (m: Money) => ReactNode }) {
  const { now, money: { money, stale } } = useWall();
  const { hidden, show, hide } = useMask(widget.config?.masked !== false);
  const login = money?.banks.filter(b => b.status === 'login') ?? [];
  let body: ReactNode;
  if (!money) body = <div className="wl-empty">{stale ? 'Cannot reach Homeboard.' : 'Loading…'}</div>;
  else if (!money.banks.length) body = <div className="wl-empty mn-empty"><button className="btn secondary sm" type="button" onClick={() => go('/setup')}>Connect a bank</button></div>;
  else if (hidden) body = <button className="mn-dots" type="button" aria-label={`Show amounts: ${title}`} onClick={show}><span aria-hidden="true">•••••</span><small>Show amounts</small></button>;
  else body = widget.config?.masked === false ? children(money) : <div className="mn-open" onClick={hide}>{children(money)}</div>;
  return (
    <section className="card wl-card mn" aria-label={title}>
      <h2 className="mn-t"><i className={icon} aria-hidden="true" />{title}</h2>
      {body}
      {money && money.banks.length > 0 && (
        <p className="mn-foot">{login.length ? <button type="button" onClick={() => go('/setup')}>{login[0].name}: sign in again in Setup</button> : null}
          <span>{stale && 'Offline · '}{money.asOf ? `Bank data from ${whenText(money.asOf, now)}` : 'Not updated yet'}</span></p>
      )}
    </section>
  );
}

function Figure({ view, none, waiting }: { view: CardsView; none: string; waiting: string }) {
  if (view.kind === 'value') return <div className="mn-fig">{view.text}</div>;
  return <div className="wl-empty">{view.kind === 'waiting' ? waiting : view.kind === 'none' ? none : 'The bank did not give a balance.'}</div>;
}
export function CardsWidget({ widget }: { widget: Widget }) {
  return <MoneyCard widget={widget} title="Card balance" icon="ri-bank-card-line">{m => <Figure view={cardsView(m)} none="No credit card is counted. Choose in Setup." waiting="Getting balances…" />}</MoneyCard>;
}
export function SpentWidget({ widget }: { widget: Widget }) {
  return <MoneyCard widget={widget} title="Spent this month" icon="ri-shopping-bag-3-line">{m => <Figure view={spendView(m)} none="Choose which accounts count in Setup." waiting="Getting transactions…" />}</MoneyCard>;
}
export function AccountsWidget({ widget }: { widget: Widget }) {
  return (
    <MoneyCard widget={widget} title="Account balances" icon="ri-wallet-3-line">{m => {
      const list = m.accounts.filter(a => a.counted);
      return list.length ? (
        <div className="wl-scroll mn-list">{list.map(a => <div key={a.id}><span><b>{a.name}</b><small>{a.type === 'credit' ? 'Owed' : 'Balance'}{a.mask ? ` ··${a.mask}` : ''}</small></span><strong>{a.balance ? amounts([a.balance]) : '–'}</strong></div>)}</div>
      ) : <div className="wl-empty">Choose which accounts count in Setup.</div>;
    }}</MoneyCard>
  );
}
