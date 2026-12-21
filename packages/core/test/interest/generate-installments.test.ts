import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { cents, period, ppm } from '../../src/types/brands';
import { generateInstallments } from '../../src/interest/generate-installments';

const c = period;

describe('generateInstallments', () => {
  it('without interest: 1,800 in 10x', () => {
    const r = generateInstallments({ total: cents(180000), n: 10, rate: null, firstPeriod: c('2027-01') });
    expect(r.valueTotal).toBe(180000);
    expect(r.installments).toHaveLength(10);
    expect(r.installments.every((p) => p.value === 18000)).toBe(true);
    expect(r.installments.map((p) => p.period)).toEqual(
      ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10'],
    );
    expect(r.installments[0]).toMatchObject({ number: 1, total: 10 });
    expect(r.installments[9]).toMatchObject({ number: 10, total: 10 });
  });
  it('with 1.99% interest: valueTotal = 20028 × 10', () => {
    const r = generateInstallments({ total: cents(180000), n: 10, rate: ppm(19900), firstPeriod: c('2027-01') });
    expect(r.valueTotal).toBe(200280);
  });
  it('rate 0 is equivalent to no interest', () => {
    const r = generateInstallments({ total: cents(10000), n: 3, rate: ppm(0), firstPeriod: c('2027-01') });
    expect(r.installments.map((p) => p.value)).toEqual([3334, 3333, 3333]);
  });
  it('vira o ano', () => {
    const r = generateInstallments({ total: cents(3000), n: 3, rate: null, firstPeriod: c('2026-12') });
    expect(r.installments.map((p) => p.period)).toEqual(['2026-12', '2027-01', '2027-02']);
  });

  it('properties: sum = valueTotal; with interest valueTotal >= total', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 60 }),
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.option(fc.integer({ min: 0, max: 300_000 }), { nil: null }),
        (n, extra, t) => {
          const total = cents(n + extra);
          const r = generateInstallments({ total, n, rate: t === null ? null : ppm(t), firstPeriod: c('2027-01') });
          const sum = r.installments.reduce((a, p) => a + p.value, 0);
          return sum === r.valueTotal && r.valueTotal >= total && r.installments.length === n;
        },
      ),
      { numRuns: 1000 },
    );
  });
});
