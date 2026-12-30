import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Vite config prepared for both:
 * 1. AWS Amplify Gen 3 (`aws amplifygen3 local run` and `aws amplifygen3 deploy`),
 *    which injects AMPLIFY_BACKEND_URL, AMPLIFY_BACKEND_PUBLISHABLE_KEY, and optional
 *    AMPLIFY_PLUGGY_SYNC_URL at build/dev time.
 * 2. Quick local mode (`npm run dev`), proxying `/api` to the local Express + SQLite server.
 *
 * Note: `server.port` is intentionally omitted so `aws amplifygen3 local run` can bind any free port.
 */
export default defineConfig({
  plugins: [react()],
  define: {
    __AMPLIFY_BACKEND_URL__: JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? ''),
    __AMPLIFY_BACKEND_PUBLISHABLE_KEY__: JSON.stringify(
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ''
    ),
    __AMPLIFY_PLUGGY_SYNC_URL__: JSON.stringify(process.env.AMPLIFY_PLUGGY_SYNC_URL ?? ''),
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
