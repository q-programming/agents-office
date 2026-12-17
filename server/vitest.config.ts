import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      reporter: ['text-summary'],
      thresholds: { statements: 85, branches: 75, functions: 85, lines: 85 },
    },
  },
  resolve: {
    alias: { '@office/shared': new URL('../shared/src/index.ts', import.meta.url).pathname },
  },
});
