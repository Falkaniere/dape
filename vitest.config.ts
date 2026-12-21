import { defineConfig } from 'vitest/config';

/** Replaces the plan's `vitest.workspace.ts`: in Vitest 5 the projects live in `test.projects`. */
export default defineConfig({
  test: {
    projects: ['packages/*/vitest.config.ts', 'apps/*/vitest.config.ts', 'apps/*/vitest.integration.config.ts', 'eval/vitest.config.ts'],
  },
});
