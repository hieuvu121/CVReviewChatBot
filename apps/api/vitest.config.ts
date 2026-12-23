import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
  },
  plugins: [
    // SWC emits the decorator metadata NestJS needs for dependency injection.
    swc.vite({ module: { type: 'es6' } }),
  ],
});
