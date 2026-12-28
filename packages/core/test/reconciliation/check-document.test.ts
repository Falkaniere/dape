import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cents, checkDocument } from '../../src';
import type { DocumentLine } from '../../src';

const line = (amount: number | null, status: DocumentLine['status'] = 'checked'): DocumentLine => ({ amount: amount === null ? null : cents(amount), status });

describe('checkDocument', () => {
  it('brief: checked lines of R$ 4.338,20 against a total of R$ 4.385,20 leave R$ 47,00 unexplained', () => {
    expect(checkDocument({ total: cents(438520), carried: cents(0), lines: [line(431970), line(1850), line(2850, 'left_out')] }))
      .toEqual({ checkedSum: 433820, recordedSum: 0, difference: 4700 });
  });

  it('a line already recorded in the app is explained, and is told apart from the checked ones', () => {
    expect(checkDocument({ total: cents(10000), carried: cents(0), lines: [line(7000), line(3000, 'recorded')] }))
      .toEqual({ checkedSum: 7000, recordedSum: 3000, difference: 0 });
  });

  it('credits subtract and an unreadable line does not count, so it shows up in the difference', () => {
    expect(checkDocument({ total: cents(9000), carried: cents(0), lines: [line(10000), line(-1500), line(null)] }))
      .toEqual({ checkedSum: 8500, recordedSum: 0, difference: 500 });
  });

  it('the balance carried from the previous statement is part of the total', () => {
    expect(checkDocument({ total: cents(12000), carried: cents(2000), lines: [line(10000)] }).difference).toBe(0);
  });

  it('is negative when the app has more than the document, and null without a total', () => {
    expect(checkDocument({ total: cents(100), carried: cents(0), lines: [line(150)] }).difference).toBe(-50);
    expect(checkDocument({ total: null, carried: cents(0), lines: [line(150)] })).toEqual({ checkedSum: 150, recordedSum: 0, difference: null });
  });

  it('the parts always add up to the total', () => {
    const lines = fc.array(fc.record({ amount: fc.integer({ min: -1e7, max: 1e7 }), status: fc.constantFrom('checked' as const, 'recorded' as const, 'left_out' as const) }));
    fc.assert(fc.property(fc.integer({ min: 0, max: 1e8 }), fc.integer({ min: -1e6, max: 1e6 }), lines, (total, carried, l) => {
      const r = checkDocument({ total: cents(total), carried: cents(carried), lines: l.map((x) => line(x.amount, x.status)) });
      expect(r.checkedSum + r.recordedSum + carried + (r.difference ?? 0)).toBe(total);
    }));
  });
});
