import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const restrictedInCore = {
  'no-restricted-globals': [
    'error',
    { name: 'Date', message: 'O core é puro: "hoje" é parâmetro.' },
    { name: 'performance', message: 'O core é puro: sem relógio.' },
    { name: 'crypto', message: 'O core é puro: sem aleatoriedade nem I/O.' },
  ],
  'no-restricted-properties': [
    'error',
    { object: 'Math', property: 'random', message: 'O core é puro: sem aleatoriedade.' },
    { object: 'Date', property: 'now', message: 'O core é puro: sem relógio.' },
  ],
  'no-restricted-syntax': [
    'error',
    { selector: "NewExpression[callee.name='Date']", message: 'O core é puro: sem new Date().' },
  ],
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        { group: ['node:*'], message: 'O core não faz I/O.' },
        { group: ['react', 'react/*', 'next', 'next/*'], message: 'O core não conhece UI.' },
        { group: ['@anthropic-ai/sdk', '@anthropic-ai/*'], message: 'O core não conhece IA.' },
        { group: ['drizzle-orm', 'drizzle-orm/*', 'postgres'], message: 'O core não conhece banco.' },
      ],
    },
  ],
};

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/.next/**', '**/coverage/**', 'real-goldens/**', '**/playwright-report/**', '**/test-results/**', 'apps/web/public/sw.js'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: { '@typescript-eslint/consistent-type-imports': 'error' },
  },
  { files: ['packages/core/src/**/*.ts'], rules: restrictedInCore },
  // Server: no console.log (financial data would leak). Only the allowlist logger.
  { files: ['apps/web/src/server/**/*.ts'], rules: { 'no-console': 'error' } },
  // service_role: only the file purge and profile deletion (and the `privileged` directory itself) may import it.
  {
    files: ['apps/web/src/**/*.ts', 'apps/web/src/**/*.tsx'],
    ignores: ['apps/web/src/server/privileged/**', 'apps/web/src/app/api/tasks/purge/**', 'apps/web/src/app/api/profile/delete/**', 'apps/web/src/app/api/billing/webhook/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/privileged', '**/privileged/*'], message: 'O cliente service_role só pode ser importado pelo expurgo de arquivos e pela exclusão de conta.' }] },
      ],
    },
  },
);
