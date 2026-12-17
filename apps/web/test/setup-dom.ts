import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// Em testes de componente (jsdom) desmonta a árvore a cada teste; em testes de servidor (node) é um no-op.
afterEach(() => {
  if (typeof document !== 'undefined') cleanup();
});
