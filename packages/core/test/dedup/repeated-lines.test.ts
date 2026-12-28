import { describe, expect, it } from 'vitest';
import { cents, civilDate, repeatedLines } from '../../src';
import type { ComparableLine } from '../../src';

const line = (over: Partial<ComparableLine> = {}): ComparableLine => ({ date: civilDate('2026-12-22'), amount: cents(1850), description: 'Padaria', installment: null, ...over });

describe('repeatedLines', () => {
  it('points at the second equal line, never at the first', () => {
    expect([...repeatedLines([line(), line({ description: 'Farmácia' }), line(), line()])]).toEqual([2, 3]);
  });

  it('ignores case and extra spaces in the description', () => {
    expect([...repeatedLines([line(), line({ description: ' PADARIA  ' })])]).toEqual([1]);
  });

  it.each([
    ['day', { date: civilDate('2026-12-23') }],
    ['amount', { amount: cents(1851) }],
    ['description', { description: 'Padaria 2' }],
    ['installment', { installment: { number: 2, total: 3 } }],
  ])('a different %s is another purchase', (_what, over) => {
    expect(repeatedLines([line(), line(over)]).size).toBe(0);
  });

  it('a line without a day or an amount cannot be compared', () => {
    expect(repeatedLines([line({ date: null }), line({ date: null }), line({ amount: null }), line({ amount: null })]).size).toBe(0);
  });
});
