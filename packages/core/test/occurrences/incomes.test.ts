import { describe, expect, it } from 'vitest';
import { cents, period, dateCivil } from '../../src/types/brands';
import { monthIncome } from '../../src/occurrences/incomes';
import type { Income } from '../../src/occurrences/incomes';

const c = period;
const base = { id: 'r', value: null, floor: null, day: null, period: null, start: dateCivil('2027-01-01'), end: null } as const;
const salary: Income = { ...base, type: 'fixed', value: cents(520000), day: 5 };

describe('monthIncome', () => {
  it('fixed without receipt is confirmed by the declared value', () => {
    expect(monthIncome(salary, c('2027-02'), [])).toEqual({ value: 520000, date: '2027-02-05', source: 'confirmed', divergence: null });
  });
  it('fixed with a different receipt: received with divergence', () => {
    const r = monthIncome(salary, c('2027-02'), [{ incomeId: 'r', period: c('2027-02'), value: cents(500000), date: dateCivil('2027-02-06') }]);
    expect(r).toEqual({ value: 500000, date: '2027-02-06', source: 'received', divergence: -20000 });
  });
  it('fixed with an equal receipt: no divergence', () => {
    const r = monthIncome(salary, c('2027-02'), [{ incomeId: 'r', period: c('2027-02'), value: cents(520000), date: dateCivil('2027-02-05') }]);
    expect(r?.divergence).toBeNull();
  });
  it('fixed respects start and end', () => {
    expect(monthIncome(salary, c('2026-12'), [])).toBeNull();
    expect(monthIncome({ ...salary, end: dateCivil('2027-03-31') }, c('2027-04'), [])).toBeNull();
  });
  it('one-off (13th salary) only in its period', () => {
    const thirteenth: Income = { ...base, id: 'd', type: 'oneOff', value: cents(300000), period: c('2027-12'), day: 20 };
    expect(monthIncome(thirteenth, c('2027-12'), [])).toEqual({ value: 300000, date: '2027-12-20', source: 'confirmed', divergence: null });
    expect(monthIncome(thirteenth, c('2027-11'), [])).toBeNull();
  });
  it('one-off without a day enters on the last day of the month (conservative)', () => {
    const vacation: Income = { ...base, id: 'f', type: 'oneOff', value: cents(100000), period: c('2027-02') };
    expect(monthIncome(vacation, c('2027-02'), [])?.date).toBe('2027-02-28');
  });
  it('variable with a floor of 0 is worth 0 by the floor source', () => {
    const gig: Income = { ...base, id: 'v', type: 'variable', floor: cents(0) };
    expect(monthIncome(gig, c('2027-02'), [])).toMatchObject({ value: 0, source: 'floor' });
  });
  it('variable with a receipt counts what was received', () => {
    const gig: Income = { ...base, id: 'v', type: 'variable', floor: cents(10000) };
    const r = monthIncome(gig, c('2027-02'), [{ incomeId: 'v', period: c('2027-02'), value: cents(25000), date: dateCivil('2027-02-10') }]);
    expect(r).toMatchObject({ value: 25000, source: 'received', divergence: 15000 });
  });
});
