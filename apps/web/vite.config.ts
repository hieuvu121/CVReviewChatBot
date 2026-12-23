import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const LOCAL_API_URL = 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    // Same-origin `/api` in development, like the Vercel rewrite in production.
    proxy: {
      '/api': LOCAL_API_URL,
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
