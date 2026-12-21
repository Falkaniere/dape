import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { cents, ppm } from '../../src/types/brands';
import { applyMonthInterest } from '../../src/interest/apply-month-interest';

describe('applyMonthInterest', () => {
  it('R$ 1.000 a 14,5%', () => {
    expect(applyMonthInterest(cents(100000), ppm(145000))).toEqual({ balance: 114500, interest: 14500 });
  });
  it('interest below half a cent disappears', () => {
    expect(applyMonthInterest(cents(3), ppm(10000)).interest).toBe(0);
  });
  it('R$ 5.000 a 14,5%', () => expect(applyMonthInterest(cents(500000), ppm(145000)).balance).toBe(572500));
  it('half-up: 0,5 centavo sobe', () => expect(applyMonthInterest(cents(50), ppm(10000)).interest).toBe(1));
  it('a rate of 0 is the identity', () => expect(applyMonthInterest(cents(1234), ppm(0))).toEqual({ balance: 1234, interest: 0 }));
  it('balance <= 0 earns no interest', () => {
    expect(applyMonthInterest(cents(-500), ppm(145000))).toEqual({ balance: -500, interest: 0 });
    expect(applyMonthInterest(cents(0), ppm(145000))).toEqual({ balance: 0, interest: 0 });
  });
  it('does not lose precision with large balances', () => {
    expect(applyMonthInterest(cents(9_000_000_000_000), ppm(145000)).interest).toBe(1_305_000_000_000);
  });

  it('property: monotonic in balance and rate', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000_000 }),
        fc.integer({ min: 0, max: 1_000_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        (s1, s2, t1, t2) => {
          const [sa, sb] = s1 <= s2 ? [s1, s2] : [s2, s1];
          const [ta, tb] = t1 <= t2 ? [t1, t2] : [t2, t1];
          const j = (s: number, t: number) => applyMonthInterest(cents(s), ppm(t)).interest;
          return j(sa, ta) <= j(sb, ta) && j(sa, ta) <= j(sa, tb);
        },
      ),
      { numRuns: 1000 },
    );
  });
});
