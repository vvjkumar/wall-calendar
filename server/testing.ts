// Test helper: the real API on a spare port, with an empty embedded database in a temporary folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

/** Call before importing anything from the server: the database and the sign-in list are read from the environment. */
export async function startApp(env: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'homeboard-test-'));
  for (const k of ['DATABASE_URL', 'POSTGRES_URL', 'DEMO', 'VERCEL', 'BASE_URL']) delete process.env[k];
  Object.assign(process.env, { DATA_DIR: dir, ALLOWED_EMAILS: 'test@example.com', ...env });
  const real = process.env.TEST_DATABASE_URL; // optional: a real Postgres, emptied first, so run the files one at a time
  if (real) {
    if (!new URL(real).pathname.includes('test')) throw new Error('TEST_DATABASE_URL is emptied by the tests: its database name must contain "test".');
    process.env.DATABASE_URL = real;
    await (await import('./db.js')).query('drop schema if exists public cascade').then(async () => (await import('./db.js')).query('create schema public'));
  }
  const { app } = await import('./app.js');
  const { query, ready } = await import('./db.js');
  const { sign } = await import('./secure.js');
  await ready;
  await query("insert into devices (id, name) values ('test-wall', 'Test wall')");
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(ok => server.once('listening', () => ok()));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    userCookie: `hb_session=${sign({ t: 'u', id: 'test@example.com', email: 'test@example.com' }, 1)}`,
    displayCookie: `hb_session=${sign({ t: 'd', id: 'test-wall' }, 1)}`,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>(ok => server.close(() => ok()));
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
