import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// In component tests (jsdom) it unmounts the tree after each test; in server tests (node) it is a no-op.
afterEach(() => {
  if (typeof document !== 'undefined') cleanup();
});
