import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  cacheDir: '.vite-cache',
  resolve: {
    alias: [
      { find: /^@open-intelligent-ui\/compiler$/, replacement: fileURLToPath(new URL('./packages/compiler/src/index.ts', import.meta.url)) },
      { find: /^@open-intelligent-ui\/core$/, replacement: fileURLToPath(new URL('./packages/core/src/index.ts', import.meta.url)) },
      { find: /^@open-intelligent-ui\/react$/, replacement: fileURLToPath(new URL('./packages/react/src/index.ts', import.meta.url)) },
      { find: /^@open-intelligent-ui\/react\/styles\.css$/, replacement: fileURLToPath(new URL('./packages/react/src/styles.css', import.meta.url)) },
    ],
  },
  build: { outDir: 'dist/playground', rollupOptions: { input: { main: resolve('index.html'), components: resolve('test/index.html') } } },
  server: { host: '127.0.0.1' },
});
