import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { cents } from '../../src/types/brands';
import { formatBrl } from '../../src/money/format-br';
import { parseBrlAmount } from '../../src/money/parse-brl-amount';

describe('valor (propriedades)', () => {
  it('parseBrlAmount(formatBrl(c)) returns c for c in [1, 10^12]', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000_000_000 }), (n) => {
        const r = parseBrlAmount(formatBrl(cents(n)));
        return r.ok && r.value === n;
      }),
      { numRuns: 2000 },
    );
  });
});
