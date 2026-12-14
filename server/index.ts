// Local / self-hosted server: the API plus the built web app. (On Vercel, api/index.ts serves the API and Vercel serves the web app.)
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import app from './app.js';

const PORT = Number(process.env.PORT || 3000);
const dist = path.resolve('dist');
const web = express();
web.use(app);
if (fs.existsSync(dist)) {
  web.use(express.static(dist, { maxAge: '1h', index: false }));
  web.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}
web.listen(PORT, '0.0.0.0', () => {
  console.log(`Homeboard on http://localhost:${PORT}${process.env.DEMO === '1' ? ' (demo data, no sign-in)' : ''}${fs.existsSync(dist) ? '' : '  (no web build yet: run "npm run build")'}`);
});
