import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: 'web',
  base: './',
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  resolve: { alias: { '@sim': at('./sim/src/index.ts') } },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: { input: { index: at('./web/index.html'), editor: at('./web/editor.html'), lab: at('./web/lab.html') } },
  },
  test: { root: '.', include: ['sim/test/**/*.test.ts'], environment: 'node' },
});
