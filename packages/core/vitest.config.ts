import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: '@dape/core', include: ['test/**/*.test.ts'] },
});
