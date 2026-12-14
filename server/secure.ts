// Signed session tokens and encrypted secrets (Google refresh tokens), from two environment secrets.
import crypto from 'node:crypto';

const prod = !!process.env.VERCEL || process.env.NODE_ENV === 'production';
const dev = 'homeboard-local-development-secret-do-not-use-in-production';

function secret(name: string) {
  const v = process.env[name];
  if (v && v.length >= 16) return v;
  if (prod && process.env.DEMO !== '1') throw new Error(`${name} is not set (use a random string of 32+ characters)`);
  return dev;
}
const key = (name: string) => crypto.createHash('sha256').update(secret(name)).digest();

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

export interface Session { t: 'u' | 'd'; id: string; email?: string; name?: string; exp: number }

export function sign(s: Omit<Session, 'exp'>, days: number): string {
  const body = b64(JSON.stringify({ ...s, exp: Date.now() + days * 864e5 }));
  const mac = crypto.createHmac('sha256', key('SESSION_SECRET')).update(body).digest('base64url');
  return `${body}.${mac}`;
}

export function verify(token: string | undefined): Session | null {
  if (!token) return null;
  const [body, mac] = token.split('.'); if (!body || !mac) return null;
  const want = crypto.createHmac('sha256', key('SESSION_SECRET')).update(body).digest();
  const got = Buffer.from(mac, 'base64url');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try { const s = JSON.parse(Buffer.from(body, 'base64url').toString()) as Session; return s.exp > Date.now() ? s : null; } catch { return null; }
}

export function encrypt(text: string): string {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key('ENCRYPTION_KEY'), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map(b64).join('.');
}
export function decrypt(blob: string): string {
  const [iv, tag, enc] = blob.split('.').map(p => Buffer.from(p, 'base64url'));
  const d = crypto.createDecipheriv('aes-256-gcm', key('ENCRYPTION_KEY'), iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

export const randomCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
export const randomToken = () => crypto.randomBytes(24).toString('base64url');
export const uid = () => crypto.randomUUID();
