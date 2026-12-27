// Plaid's own window for signing in to a bank. The bank password goes to Plaid or the bank, never to Homeboard.
import { api } from './api';

const SRC = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js', KEY = 'hb-plaid';
interface Handler { open(): void; destroy(): void }
interface Meta { institution?: { name?: string; institution_id?: string } | null }
declare global { interface Window { Plaid?: { create(o: { token: string; receivedRedirectUri?: string; onSuccess(publicToken: string, meta: Meta): void; onExit(err: { display_message?: string; error_message?: string } | null): void }): Handler } } }

let script: Promise<void> | null = null;
const loadPlaid = () => (script ??= new Promise<void>((ok, bad) => {
  const s = document.createElement('script'); s.src = SRC; s.onload = () => ok();
  s.onerror = () => { script = null; s.remove(); bad(new Error('Could not load Plaid. Check the connection, or turn off an ad blocker for this page.')); };
  document.head.append(s);
}));

const keep = (v: { token: string; itemId?: string } | null) => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* private mode */ } };
/** The connection that was under way when a bank's own page took over. */
export function pending(): { token: string; itemId?: string } | null { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }

/** Opens Plaid. With `itemId` the bank asks for its sign-in again; with `receivedRedirectUri` it carries on after the bank's own page. */
export async function openPlaid(o: { itemId?: string; receivedRedirectUri?: string } = {}): Promise<'connected' | 'repaired' | 'closed'> {
  const resumed = o.receivedRedirectUri ? pending() : null;
  if (o.receivedRedirectUri && !resumed) throw new Error('Start connecting again.');
  const itemId = resumed ? resumed.itemId : o.itemId;
  const [token] = await Promise.all([resumed ? resumed.token : api.post<{ token: string }>('/api/plaid/link', { itemId }).then(r => r.token), loadPlaid()]);
  keep({ token, itemId });
  return new Promise((ok, bad) => {
    const handler = window.Plaid!.create({
      token, ...(o.receivedRedirectUri ? { receivedRedirectUri: o.receivedRedirectUri } : {}),
      onSuccess: async (publicToken, meta) => {
        keep(null);
        try {
          if (itemId) await api.post(`/api/plaid/items/${itemId}/sync`);
          else await api.post('/api/plaid/connect', { publicToken, institution: { id: meta.institution?.institution_id, name: meta.institution?.name } });
          ok(itemId ? 'repaired' : 'connected');
        } catch (e) { bad(e); } finally { handler.destroy(); }
      },
      onExit: err => { keep(null); handler.destroy(); if (err) bad(new Error(err.display_message || err.error_message || 'The bank did not connect.')); else ok('closed'); },
    });
    handler.open();
  });
}
