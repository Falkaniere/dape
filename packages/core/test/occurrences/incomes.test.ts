import { describe, expect, it } from 'vitest';
import { cents, referenceMonth, civilDate } from '../../src/types/brands';
import { monthIncome } from '../../src/occurrences/incomes';
import type { Income } from '../../src/occurrences/incomes';

const c = referenceMonth;
const base = { id: 'r', amount: null, floor: null, day: null, referenceMonth: null, start: civilDate('2027-01-01'), end: null } as const;
const salary: Income = { ...base, type: 'fixed', amount: cents(520000), day: 5 };

describe('monthIncome', () => {
  it('fixed without a receipt is confirmed by the declared amount', () => {
    expect(monthIncome(salary, c('2027-02'), [])).toEqual({ amount: 520000, date: '2027-02-05', source: 'confirmed', divergence: null });
  });
  it('fixed with a different receipt: received with divergence', () => {
    const r = monthIncome(salary, c('2027-02'), [{ incomeId: 'r', referenceMonth: c('2027-02'), amount: cents(500000), date: civilDate('2027-02-06') }]);
    expect(r).toEqual({ amount: 500000, date: '2027-02-06', source: 'received', divergence: -20000 });
  });
  it('fixed with an equal receipt: no divergence', () => {
    const r = monthIncome(salary, c('2027-02'), [{ incomeId: 'r', referenceMonth: c('2027-02'), amount: cents(520000), date: civilDate('2027-02-05') }]);
    expect(r?.divergence).toBeNull();
  });
  it('fixed respects start and end', () => {
    expect(monthIncome(salary, c('2026-12'), [])).toBeNull();
    expect(monthIncome({ ...salary, end: civilDate('2027-03-31') }, c('2027-04'), [])).toBeNull();
  });
  it('one-off (13th salary) only in its reference month', () => {
    const thirteenthSalary: Income = { ...base, id: 'd', type: 'one_off', amount: cents(300000), referenceMonth: c('2027-12'), day: 20 };
    expect(monthIncome(thirteenthSalary, c('2027-12'), [])).toEqual({ amount: 300000, date: '2027-12-20', source: 'confirmed', divergence: null });
    expect(monthIncome(thirteenthSalary, c('2027-11'), [])).toBeNull();
  });
  it('one-off without a day enters on the last day of the month (conservative)', () => {
    const vacation: Income = { ...base, id: 'f', type: 'one_off', amount: cents(100000), referenceMonth: c('2027-02') };
    expect(monthIncome(vacation, c('2027-02'), [])?.date).toBe('2027-02-28');
  });
  it('variable with floor 0 is worth 0 from the floor source', () => {
    const bico: Income = { ...base, id: 'v', type: 'variable', floor: cents(0) };
    expect(monthIncome(bico, c('2027-02'), [])).toMatchObject({ amount: 0, source: 'floor' });
  });
  it('variable with a receipt counts what was received', () => {
    const bico: Income = { ...base, id: 'v', type: 'variable', floor: cents(10000) };
    const r = monthIncome(bico, c('2027-02'), [{ incomeId: 'v', referenceMonth: c('2027-02'), amount: cents(25000), date: civilDate('2027-02-10') }]);
    expect(r).toMatchObject({ amount: 25000, source: 'received', divergence: 15000 });
  });
});
