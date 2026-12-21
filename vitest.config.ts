import { defineConfig } from 'vitest/config';

/** Substitui o `vitest.workspace.ts` do plano: no Vitest 5 os projetos ficam em `test.projects`. */
export default defineConfig({
  test: {
    projects: ['packages/*/vitest.config.ts', 'apps/*/vitest.config.ts', 'apps/*/vitest.integration.config.ts', 'eval/vitest.config.ts'],
  },
});
