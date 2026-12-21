import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { cents, ppm } from '../../src/types/brands';
import { evolutionDebt } from '../../src/interest/evolution-debt';

const evolution = (balance: number, rate: number, payment: number, months = 120) =>
  evolutionDebt({ balance: cents(balance), rate: ppm(rate), payment: cents(payment), months });

describe('evolutionDebt', () => {
  it('payment 700 < interest 725: the debt grows', () => {
    const r = evolution(500000, 145000, 70000);
    expect(r.settlesInMonth).toBeNull();
    expect(r.reason).toBe('debt_grows');
  });
  it('payment 725 = interest: stable', () => {
    const r = evolution(500000, 145000, 72500);
    expect(r.settlesInMonth).toBeNull();
    expect(r.reason).toBe('debt_stable');
    expect(r.months.every((m) => m.balanceFinal === 500000)).toBe(true);
  });
  it('payment 1,000 settles in month 10 with a final balance of 0', () => {
    const r = evolution(500000, 145000, 100000);
    expect(r.settlesInMonth).toBe(10);
    expect(r.months).toHaveLength(10);
    expect(r.months[9]?.balanceFinal).toBe(0);
    expect(r.reason).toBeUndefined();
  });
  it('first month: interest before the payment', () => {
    const r = evolution(500000, 145000, 100000);
    expect(r.months[0]).toEqual({ month: 1, balanceInitial: 500000, interest: 72500, payment: 100000, balanceFinal: 472500 });
  });
  it('500000 at 2% paying 500 settles in month 12 and the last payment is partial', () => {
    const r = evolution(500000, 20000, 50000);
    expect(r.settlesInMonth).toBe(12);
    const last = r.months[11];
    expect(last?.payment).toBeLessThan(50000);
    expect(last?.balanceFinal).toBe(0);
  });
  it('without settling within the horizon: null without a reason', () => {
    const r = evolution(500000, 20000, 50000, 5);
    expect(r.settlesInMonth).toBeNull();
    expect(r.reason).toBeUndefined();
    expect(r.months).toHaveLength(5);
  });
  it('a debt that explodes stops before overflowing the safe integer', () => {
    const r = evolution(4, 375000, 1);
    expect(r.settlesInMonth).toBeNull();
    expect(r.reason).toBe('debt_grows');
    expect(r.months.length).toBeLessThan(120);
  });
  it('an already settled debt', () => {
    expect(evolution(0, 145000, 1000)).toEqual({ months: [], settlesInMonth: 0 });
  });

  it('property: payment <= the 1st month\'s interest never yields a settlement date', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000_000 }),
        fc.integer({ min: 1, max: 500_000 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (balance, rate, fraction) => {
          const interest1 = Math.floor((balance * rate + 500000) / 1_000_000);
          const payment = Math.max(1, Math.floor(interest1 * fraction));
          fc.pre(payment <= interest1);
          return evolution(balance, rate, payment, 120).settlesInMonth === null;
        },
      ),
      { numRuns: 1000 },
    );
  });
});
