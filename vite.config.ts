import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: 'web',
  base: './',
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  resolve: {
    alias: [
      // the old single-wall sim, played by the current web build until WP8 replaces the shell
      { find: /^@sim-old$/, replacement: at('./sim/old/src/index.ts') },
      // the new sim (handoff/sim-spec.md); '@sim/x' reaches sim/src/x.ts
      { find: /^@sim$/, replacement: at('./sim/src/index.ts') },
      { find: /^@sim\/(.*)$/, replacement: at('./sim/src/') + '$1' },
      { find: /^@meta\/(.*)$/, replacement: at('./meta/src/') + '$1' },
    ],
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: { input: { index: at('./web/index.html'), editor: at('./web/editor.html'), lab: at('./web/lab.html'), lab2: at('./web/lab2.html'), lab3: at('./web/lab3.html') } },
  },
  test: {
    root: '.',
    include: ['sim/test/**/*.test.ts', 'sim/old/test/**/*.test.ts', 'meta/test/**/*.test.ts', 'web/test/**/*.test.ts'],
    environment: 'node',
  },
});
