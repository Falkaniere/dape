import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const restrictedInCore = {
  'no-restricted-globals': [
    'error',
    { name: 'Date', message: 'The core is pure: "today" is a parameter.' },
    { name: 'performance', message: 'The core is pure: no clock.' },
    { name: 'crypto', message: 'The core is pure: no randomness or I/O.' },
  ],
  'no-restricted-properties': [
    'error',
    { object: 'Math', property: 'random', message: 'The core is pure: no randomness.' },
    { object: 'Date', property: 'now', message: 'The core is pure: no clock.' },
  ],
  'no-restricted-syntax': [
    'error',
    { selector: "NewExpression[callee.name='Date']", message: 'The core is pure: no new Date().' },
  ],
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        { group: ['node:*'], message: 'The core does no I/O.' },
        { group: ['react', 'react/*', 'next', 'next/*'], message: 'The core knows nothing about UI.' },
        { group: ['@anthropic-ai/sdk', '@anthropic-ai/*'], message: 'The core knows nothing about AI.' },
        { group: ['drizzle-orm', 'drizzle-orm/*', 'postgres'], message: 'The core knows nothing about the database.' },
      ],
    },
  ],
};

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/.next/**', '**/coverage/**', 'golden-real/**', '**/playwright-report/**', '**/test-results/**', 'apps/web/public/sw.js'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: { '@typescript-eslint/consistent-type-imports': 'error' },
  },
  { files: ['packages/core/src/**/*.ts'], rules: restrictedInCore },
  // Server: no console.log (financial data would leak). Only the allowlist logger.
  { files: ['apps/web/src/server/**/*.ts'], rules: { 'no-console': 'error' } },
  // service_role: only the file purge and account deletion (and the `privileged` directory itself) may import it.
  {
    files: ['apps/web/src/**/*.ts', 'apps/web/src/**/*.tsx'],
    ignores: ['apps/web/src/server/privileged/**', 'apps/web/src/app/api/tasks/purge/**', 'apps/web/src/app/api/account/delete/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/privileged', '**/privileged/*'], message: 'The service_role client can only be imported by the file purge and by account deletion.' }] },
      ],
    },
  },
);
