import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The web app lives in web/; in development the API and Google sign-in are proxied to the Node server.
export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: {
    host: true,
    port: 5173,
    proxy: { '/api': 'http://localhost:3000', '/auth': 'http://localhost:3000' },
  },
});
