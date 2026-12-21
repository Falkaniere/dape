import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: '@dape/eval', include: ['test/**/*.test.ts'] },
});
