import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const restritosNoCore = {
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
  { ignores: ['**/node_modules/**', '**/.next/**', '**/coverage/**', 'golden-reais/**', '**/playwright-report/**', '**/test-results/**', 'apps/web/public/sw.js'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: { '@typescript-eslint/consistent-type-imports': 'error' },
  },
  { files: ['packages/core/src/**/*.ts'], rules: restritosNoCore },
  // Servidor: nada de console.log (dado financeiro vazaria). Só o logger com allowlist.
  { files: ['apps/web/src/server/**/*.ts'], rules: { 'no-console': 'error' } },
  // service_role: só o expurgo de arquivos e a exclusão de conta (e o próprio diretório `privilegiado`) podem importá-lo.
  {
    files: ['apps/web/src/**/*.ts', 'apps/web/src/**/*.tsx'],
    ignores: ['apps/web/src/server/privilegiado/**', 'apps/web/src/app/api/tarefas/expurgo/**', 'apps/web/src/app/api/conta/excluir/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/privilegiado', '**/privilegiado/*'], message: 'O cliente service_role só pode ser importado pelo expurgo de arquivos e pela exclusão de conta.' }] },
      ],
    },
  },
);
