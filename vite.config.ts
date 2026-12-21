import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';

const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(({ mode }) => {
  const portalBuild = mode === 'portal' || loadEnv(mode, '.', '').VITE_PORTAL_BUILD === 'true';

  return {
    root: 'web',
    base: './',
    define: {
      __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)),
      __PORTAL_BUILD__: JSON.stringify(portalBuild),
    },
    resolve: { alias: { '@sim': at('./sim/src/index.ts') } },
    build: {
      outDir: '../dist',
      emptyOutDir: true,
      rollupOptions: {
        input: portalBuild
          ? { index: at('./web/index.html') }
          : { index: at('./web/index.html'), editor: at('./web/editor.html') },
      },
    },
    test: { root: '.', include: ['sim/test/**/*.test.ts', 'web/test/**/*.test.ts'], environment: 'node' },
  };
});
