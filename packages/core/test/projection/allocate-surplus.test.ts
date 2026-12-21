import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { cents, ppm } from '../../src/types/brands';
import { allocateSurplus } from '../../src/projection/allocate-surplus';

const div = (id: string, balance: number, rate: number, priority = 0) => ({ id, balance: cents(balance), rate: ppm(rate), priority });

describe('allocateSurplus', () => {
  it('avalanche: highest rate first, the rest goes to the next one', () => {
    const r = allocateSurplus(cents(100000), [div('A', 50000, 145000), div('B', 200000, 80000)], 'avalanche');
    expect(r).toEqual([{ id: 'A', amount: 50000 }, { id: 'B', amount: 50000 }]);
  });
  it('avalanche: a rate tie goes to the lowest priority, then the id', () => {
    const r = allocateSurplus(cents(10), [div('b', 100, 1000, 2), div('a', 100, 1000, 2), div('c', 100, 1000, 1)], 'avalanche');
    expect(r).toEqual([{ id: 'c', amount: 10 }]);
    const r2 = allocateSurplus(cents(10), [div('b', 100, 1000, 2), div('a', 100, 1000, 2)], 'avalanche');
    expect(r2).toEqual([{ id: 'a', amount: 10 }]);
  });
  it('ordem manual: pela prioridade, ignorando a taxa', () => {
    const r = allocateSurplus(cents(100000), [div('A', 50000, 145000, 2), div('B', 200000, 80000, 1)], 'manual_order');
    expect(r).toEqual([{ id: 'B', amount: 100000 }]);
  });
  it('never pays beyond the balance and ignores surplus ≤ 0 or balance ≤ 0', () => {
    expect(allocateSurplus(cents(1000), [div('A', 300, 1000)], 'avalanche')).toEqual([{ id: 'A', amount: 300 }]);
    expect(allocateSurplus(cents(0), [div('A', 300, 1000)], 'avalanche')).toEqual([]);
    expect(allocateSurplus(cents(-5), [div('A', 300, 1000)], 'avalanche')).toEqual([]);
    expect(allocateSurplus(cents(500), [div('A', 0, 1000)], 'avalanche')).toEqual([]);
  });
  it('property: sum = min(surplus, Σ balances) and no installment exceeds the balance', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.array(fc.record({ balance: fc.integer({ min: 0, max: 500_000 }), rate: fc.integer({ min: 0, max: 200_000 }), priority: fc.integer({ min: 0, max: 5 }) }), { maxLength: 5 }),
        fc.constantFrom('avalanche' as const, 'manual_order' as const),
        (surplus, list, strategy) => {
          const debts = list.map((x, i) => div(`d${i}`, x.balance, x.rate, x.priority));
          const r = allocateSurplus(cents(surplus), debts, strategy);
          const sum = r.reduce((t, x) => t + x.amount, 0);
          const totalBalances = debts.reduce((t, x) => t + x.balance, 0);
          return sum === Math.min(surplus, totalBalances) && r.every((x) => x.amount <= (debts.find((d) => d.id === x.id)?.balance ?? 0));
        },
      ),
      { numRuns: 1000 },
    );
  });
});
