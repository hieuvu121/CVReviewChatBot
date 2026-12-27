import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
    // The app checks its AI config at startup. Fake values: no test calls a real provider.
    env: { AI_CHAIN: 'gemini:test-model', GEMINI_API_KEY: 'test-key' },
  },
  plugins: [
    // SWC emits the decorator metadata NestJS needs for dependency injection.
    swc.vite({ module: { type: 'es6' } }),
  ],
});
