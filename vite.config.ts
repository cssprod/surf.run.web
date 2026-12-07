import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'web',
  base: './',
  resolve: {
    alias: { '@sim': fileURLToPath(new URL('./sim/src/index.ts', import.meta.url)) },
  },
  build: { outDir: '../dist', emptyOutDir: true },
  test: { root: '.', include: ['sim/test/**/*.test.ts'], environment: 'node' },
});
