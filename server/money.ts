// Totals for the wall: what the cards owe, and what has been spent this month. Only sums and account names leave the server.
import { query } from './db.js';
import { configured, refreshStale } from './plaid.js';
import type { Amount, Money } from '../web/src/lib/types.js';

const amounts = (rows: { currency: string; value: unknown }[]): Amount[] => rows.map(r => ({ currency: r.currency, value: Math.round(Number(r.value) * 100) / 100 }));

/** `today` is the wall's own date, so the month turns over at midnight at home and not in UTC. */
export async function money(today: string): Promise<Money> {
  await refreshStale();
  const month = today.slice(0, 7);
  const [banks, accounts, cards, spent] = await Promise.all([
    query('select id, name, status, coalesce(bank_at, synced_at) as synced_at from plaid_items order by created_at, id'),
    query('select id, item_id, name, mask, type, current, currency, counted, duplicate from plaid_accounts where not gone order by type, name, id'),
    query(`select coalesce(currency, 'USD') as currency, sum(current) as value from plaid_accounts
      where counted and not gone and type = 'credit' and current is not null group by 1 order by 2 desc`),
    // Plaid: a positive amount is money going out, so refunds take away. Moving money or paying off a card is not spending.
    query(`select coalesce(t.currency, a.currency, 'USD') as currency, sum(t.amount) as value from plaid_transactions t join plaid_accounts a on a.id = t.account_id
      where a.counted and not a.gone and a.type in ('credit', 'depository') and left(t.date, 7) = $1
        and coalesce(t.category, '') not in ('INCOME', 'TRANSFER_IN', 'TRANSFER_OUT', 'LOAN_DISBURSEMENTS') and coalesce(t.detail, '') <> 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT'
      group by 1 order by 2 desc`, [month]),
  ]);
  const used = banks.filter(b => accounts.some(a => a.item_id === b.id && a.counted));
  const dates = used.flatMap(b => (b.synced_at ? [+new Date(b.synced_at)] : []));
  return {
    configured: configured(), month, cards: amounts(cards as any), spent: amounts(spent as any),
    spentReady: !banks.some(b => b.status === 'pending' && (used.includes(b) || !accounts.some(a => a.item_id === b.id))), // a new bank has no accounts yet
    asOf: dates.length ? new Date(Math.min(...dates)).toISOString() : null,
    banks: banks.map(b => ({ id: b.id, name: b.name, status: b.status, syncedAt: b.synced_at ? new Date(b.synced_at).toISOString() : null })),
    accounts: accounts.map(a => ({
      id: a.id, bankId: a.item_id, name: a.name, mask: a.mask, type: a.type, counted: a.counted, duplicate: a.duplicate,
      balance: a.current === null ? null : { currency: a.currency ?? 'USD', value: Number(a.current) },
    })),
  };
}
