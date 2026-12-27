// Banks and cards through Plaid, over plain fetch. Balances and spending are kept in Postgres and checked again when they are old and someone looks.
import crypto from 'node:crypto';
import { query, tx } from './db.js';
import { baseUrl } from './google.js';
import { decrypt, encrypt, uid } from './secure.js';

const env = () => (process.env.PLAID_ENV === 'production' ? 'production' : 'sandbox');
export const configured = () => !!(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);

export class PlaidError extends Error {
  status = 502;
  constructor(public code: string, message: string) { super(message); }
}

async function call(path: string, body: object): Promise<any> {
  let r: Response;
  try {
    r = await fetch(`https://${env()}.plaid.com${path}`, {
      method: 'POST', signal: AbortSignal.timeout(20_000), body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'Plaid-Version': '2020-09-14', 'PLAID-CLIENT-ID': process.env.PLAID_CLIENT_ID!, 'PLAID-SECRET': process.env.PLAID_SECRET! },
    });
  } catch { throw new PlaidError('UNREACHABLE', 'Could not reach Plaid. Try again in a minute.'); }
  const j = (await r.json().catch(() => ({}))) as any;
  if (!r.ok) throw new PlaidError(String(j.error_code || r.status), j.display_message || j.error_message || 'Plaid could not do that.');
  return j;
}

async function tokenOf(itemId: string): Promise<string> {
  const r = await query('select access_enc from plaid_items where id = $1', [itemId]);
  if (!r.length) throw Object.assign(new PlaidError('NO_ITEM', 'That bank is no longer connected.'), { status: 404 });
  return decrypt(r[0].access_enc);
}

/** What Plaid's window needs to open. With `itemId` it asks for that bank's sign-in again. */
export async function linkToken(userId: string, itemId?: string): Promise<string> {
  const back = `${baseUrl()}/connect-bank`; // where a bank's own sign-in page returns to
  const j = await call('/link/token/create', {
    client_name: 'Homeboard', language: 'en', country_codes: ['US'],
    user: { client_user_id: crypto.createHash('sha256').update(userId).digest('hex') }, // an id only; Plaid is not given the address
    ...(back.startsWith('https') ? { redirect_uri: back } : {}),
    ...(itemId ? { access_token: await tokenOf(itemId) } : { products: ['transactions'], transactions: { days_requested: 90 } }),
  });
  return j.link_token;
}

export async function connect(publicToken: string, institution: { id?: string; name?: string }): Promise<string> {
  const j = await call('/item/public_token/exchange', { public_token: publicToken });
  const id = uid(); // saved before anything else can fail: the bank has already used one of the plan's places
  await query('insert into plaid_items (id, access_enc, institution_id, name) values ($1, $2, $3, $4)', [id, encrypt(j.access_token), institution.id || null, institution.name || 'Bank']);
  await syncItem(id).catch(() => { /* the status says so, and it is tried again soon */ });
  return id;
}

/** Every change since the last sync. If the data changes part-way, Plaid wants the whole run started again from the first cursor. */
async function changes(token: string, cursor: string | null) {
  for (let attempt = 0; ; attempt++) {
    const upserts = new Map<string, any>(), removed = new Set<string>();
    let at = cursor, notReady = false;
    try {
      for (;;) {
        const p = await call('/transactions/sync', { access_token: token, count: 500, ...(at ? { cursor: at } : {}) });
        for (const t of [...p.added, ...p.modified]) { upserts.set(t.transaction_id, t); removed.delete(t.transaction_id); }
        for (const t of p.removed) { upserts.delete(t.transaction_id); removed.add(t.transaction_id); }
        at = p.next_cursor || at; notReady = p.transactions_update_status === 'NOT_READY';
        if (!p.has_more) return { upserts: [...upserts.values()], removed: [...removed], cursor: at, notReady };
      }
    } catch (e) { if (!(e instanceof PlaidError) || e.code !== 'TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION' || attempt >= 3) throw e; }
  }
}

/** The same account seen through another login: same bank, last digits, kind and name. */
const SAME = 'o.mask is not distinct from n.mask and o.subtype is not distinct from n.subtype and o.name = n.name';

export async function syncItem(itemId: string): Promise<void> {
  const token = await tokenOf(itemId);
  await query('update plaid_items set checked_at = now() where id = $1', [itemId]);
  try {
    const item = (await query('select cursor, institution_id, name from plaid_items where id = $1', [itemId]))[0];
    const [{ accounts }, info] = await Promise.all([call('/accounts/get', { access_token: token }), call('/item/get', { access_token: token }).catch(() => null)]);
    const bankAt = info?.status?.transactions?.last_successful_update ?? null; // when the bank itself last answered Plaid, which can be days before now
    const shared = new Set((await query('select id from plaid_accounts where item_id = $1 and not gone', [itemId])).map(r => r.id));
    const full = accounts.some((a: any) => !shared.has(a.account_id)); // an account new to this login: its earlier spending is behind the cursor
    const ch = await changes(token, full ? null : item.cursor);
    const rows = accounts.map((a: any) => ({ id: a.account_id, name: a.name || a.official_name || 'Account', mask: a.mask ?? null, type: a.type, subtype: a.subtype ?? null, current: a.balances?.current ?? null, currency: a.balances?.iso_currency_code ?? a.balances?.unofficial_currency_code ?? null }));
    const known = new Set(rows.map((a: any) => a.id));
    // Only what the totals need: no shop names or descriptions
    const spending = ch.upserts.filter(t => known.has(t.account_id)).map(t => ({ id: t.transaction_id, account_id: t.account_id, date: t.date, amount: t.amount, currency: t.iso_currency_code ?? t.unofficial_currency_code ?? null, category: t.personal_finance_category?.primary ?? null, detail: t.personal_finance_category?.detailed ?? null }));
    await tx(async q => { // all or nothing: a failure leaves the last good figures
      await q(`insert into plaid_accounts (id, item_id, name, mask, type, subtype, current, currency, counted, duplicate)
        select n.id, $1, n.name, n.mask, n.type, n.subtype, n.current, n.currency, not d.dup, d.dup
        from jsonb_to_recordset($2::jsonb) as n(id text, name text, mask text, type text, subtype text, current numeric, currency text)
        cross join lateral (select exists (select 1 from plaid_accounts o join plaid_items i on i.id = o.item_id
          where o.item_id <> $1 and not o.gone and ${SAME} and coalesce(i.institution_id, i.name) = $3) as dup) d
        on conflict (id) do update set name = excluded.name, mask = excluded.mask, type = excluded.type, subtype = excluded.subtype, current = excluded.current, currency = excluded.currency, gone = false`,
      [itemId, JSON.stringify(rows), item.institution_id ?? item.name]);
      // An account the bank no longer shares is set aside, not deleted: it often comes back, and whether it counts was someone's choice.
      await q('update plaid_accounts set gone = true where item_id = $1 and not (id = any($2::text[]))', [itemId, [...known]]);
      if (full) await q('delete from plaid_transactions where account_id = any($1::text[])', [[...known]]);
      await q(`insert into plaid_transactions (id, account_id, date, amount, currency, category, detail)
        select * from jsonb_to_recordset($1::jsonb) as n(id text, account_id text, date text, amount numeric, currency text, category text, detail text)
        on conflict (id) do update set account_id = excluded.account_id, date = excluded.date, amount = excluded.amount, currency = excluded.currency, category = excluded.category, detail = excluded.detail`, [JSON.stringify(spending)]);
      await q('delete from plaid_transactions where id = any($1::text[])', [ch.removed]);
      await q('update plaid_items set cursor = $2, status = $3, synced_at = now(), bank_at = coalesce($4::timestamptz, bank_at) where id = $1', [itemId, ch.cursor, ch.notReady ? 'pending' : 'ok', bankAt]);
    });
  } catch (e) {
    const login = e instanceof PlaidError && ['ITEM_LOGIN_REQUIRED', 'ACCESS_NOT_GRANTED', 'INVALID_CREDENTIALS', 'INVALID_UPDATED_USERNAME'].includes(e.code);
    await query("update plaid_items set status = case when $2 then 'login' when status = 'pending' then 'pending' else 'error' end where id = $1", [itemId, login]);
    throw e;
  }
}

/** Checks banks not looked at lately. The update claims each one, so a wall and a phone looking together check it once. */
export async function refreshStale(): Promise<void> {
  if (!configured()) return;
  const due = await query(`update plaid_items set checked_at = now() where checked_at is null or checked_at < now() -
    case status when 'pending' then interval '1 minute' when 'error' then interval '15 minutes' else interval '3 hours' end returning id`);
  await Promise.allSettled(due.map(r => syncItem(r.id)));
}

export async function disconnect(itemId: string): Promise<void> {
  const token = await tokenOf(itemId);
  const testBank = token.startsWith('access-sandbox-') && env() === 'production'; // left over from trying it out; Plaid's live side does not know it
  if (!testBank) {
    try { await call('/item/remove', { access_token: token }); }
    catch (e) { if (!(e instanceof PlaidError) || e.code !== 'ITEM_NOT_FOUND') throw e; }
  }
  await tx(async q => {
    // Copies of these accounts under other logins, which were left out so nothing counted twice
    const copies = await q(`select n.id as old, n.counted, o.id, o.duplicate from plaid_accounts n join plaid_items ni on ni.id = n.item_id
      join plaid_accounts o on o.item_id <> n.item_id and not o.gone and ${SAME}
      join plaid_items oi on oi.id = o.item_id and coalesce(oi.institution_id, oi.name) = coalesce(ni.institution_id, ni.name)
      where n.item_id = $1 order by oi.created_at, o.id`, [itemId]);
    await q('delete from plaid_items where id = $1', [itemId]);
    for (const old of new Set(copies.map(c => c.old))) {
      const left = copies.filter(c => c.old === old);
      if (left.every(c => c.duplicate)) await q('update plaid_accounts set duplicate = false, counted = counted or $2 where id = $1', [left[0].id, left[0].counted]); // one takes its place
    }
  });
}
