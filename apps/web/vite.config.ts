import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** Where `/api` goes in development and preview; Docker Compose points it at the API container. */
const API_URL = process.env.API_PROXY_TARGET ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    // Same-origin `/api` in development, like the Vercel rewrite in production.
    proxy: {
      '/api': API_URL,
    },
  },
  preview: {
    // `vite preview` serves the built app (Docker); it needs the same `/api` forwarding.
    proxy: {
      '/api': API_URL,
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
