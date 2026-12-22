import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(({ mode }) => {
  const portalBuild = mode === 'portal';
  return defineConfig({
  root: 'web',
  base: './',
  define: { __PORTAL__: JSON.stringify(portalBuild), __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  resolve: {
    alias: [
      // the sim (handoff/sim-spec.md); '@sim/x' reaches sim/src/x.ts
      { find: /^@sim$/, replacement: at('./sim/src/index.ts') },
      { find: /^@sim\/(.*)$/, replacement: at('./sim/src/') + '$1' },
      { find: /^@meta\/(.*)$/, replacement: at('./meta/src/') + '$1' },
    ],
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: { input: portalBuild
      ? { index: at('./web/index.html') }
      : { index: at('./web/index.html'), editor: at('./web/editor.html'), lab2: at('./web/lab2.html'), lab3: at('./web/lab3.html') } },
  },
  test: {
    root: '.',
    include: ['sim/test/**/*.test.ts', 'meta/test/**/*.test.ts', 'web/test/**/*.test.ts'],
    environment: 'node',
  },
  });
});
