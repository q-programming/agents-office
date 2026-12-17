import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@office/shared': new URL('../shared/src/index.ts', import.meta.url).pathname },
  },
  server: {
    port: 5173,
    proxy: {
      '/events': { target: 'http://127.0.0.1:3333', changeOrigin: false },
      '/api': 'http://127.0.0.1:3333',
    },
  },
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 700 },
  test: { environment: 'jsdom', include: ['src/**/*.test.ts?(x)'], globals: true },
});
