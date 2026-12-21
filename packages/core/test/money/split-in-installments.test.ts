import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { cents } from '../../src/types/brands';
import { splitInInstallments } from '../../src/money/split-in-installments';

describe('splitInInstallments', () => {
  it('10000 / 3', () => expect(splitInInstallments(cents(10000), 3)).toEqual([3334, 3333, 3333]));
  it('10000 / 7 (integer remainder on the 1st)', () => {
    expect(splitInInstallments(cents(10000), 7)).toEqual([1432, 1428, 1428, 1428, 1428, 1428, 1428]);
  });
  it('180000 / 10', () => expect(splitInInstallments(cents(180000), 10)).toEqual(Array(10).fill(18000)));
  it('n = 1 devolve o total', () => expect(splitInInstallments(cents(500), 1)).toEqual([500]));
  it('an invalid n throws', () => {
    expect(() => splitInInstallments(cents(100), 0)).toThrow();
    expect(() => splitInInstallments(cents(100), 1.5)).toThrow();
  });
  it('a total smaller than n throws', () => expect(() => splitInInstallments(cents(2), 3)).toThrow());

  it('propriedade: soma exata, tamanho n, todas > 0, 2..n iguais', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 120 }), fc.integer({ min: 0, max: 10_000_000 }), (n, extra) => {
        const total = cents(n + extra);
        const p = splitInInstallments(total, n);
        const sum = p.reduce((a, b) => a + b, 0);
        return sum === total && p.length === n && p.every((v) => v > 0) && p.slice(1).every((v) => v === p[1]);
      }),
      { numRuns: 1000 },
    );
  });
});
