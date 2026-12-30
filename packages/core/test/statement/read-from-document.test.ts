import { expect, it } from 'vitest';
import { READ_FROM_DOCUMENT } from '../../src/statement/read-from-document';

it('what the user typed or photographed is not a statement of the bank', () => {
  expect(['pdf', 'spreadsheet', 'manual', 'chat', 'photo'].map((x) => READ_FROM_DOCUMENT.has(x))).toEqual([true, true, false, false, false]);
});
