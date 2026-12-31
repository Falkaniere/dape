import { describe, expect, it } from 'vitest';
import { billTerms, upcomingChange } from '../../src/occurrences/bill-terms';
import type { BillChange } from '../../src/occurrences/bill-terms';
import type { Bill } from '../../src/occurrences/bills';
import { cents, civilDate, referenceMonth as m } from '../../src/types/brands';

const change = (from: string, amount: number, dueDay = 5): BillChange => ({ from: m(from), amount: cents(amount), dueDay });
const rent = (...changes: BillChange[]): Bill => ({
  id: 'r', description: 'Aluguel', amount: cents(1000), recurrence: 'monthly', dueDay: 5, dueMonth: null, start: civilDate('2027-01-01'), end: null, changes,
});
const amounts = (b: Bill, ...months: string[]) => months.map((c) => billTerms(b, m(c)).amount);

describe('billTerms', () => {
  it('are the registered ones without a change', () => {
    const bill = rent();
    delete bill.changes;
    expect(billTerms(bill, m('2027-03'))).toEqual({ amount: 1000, dueDay: 5 });
  });
  it('change from the chosen month on, across the year, and never before it', () => {
    const b = rent(change('2027-12', 1200, 8));
    expect(amounts(b, '2027-11', '2027-12', '2028-01')).toEqual([1000, 1200, 1200]);
    expect(billTerms(b, m('2027-12')).dueDay).toBe(8);
  });
  it('the change recorded last replaces the ones scheduled for later, and keeps what came before it', () => {
    expect(amounts(rent(change('2027-03', 1200), change('2027-05', 1300)), '2027-02', '2027-04', '2027-05')).toEqual([1000, 1200, 1300]);
    expect(amounts(rent(change('2027-05', 1300), change('2027-03', 1200)), '2027-02', '2027-04', '2027-05')).toEqual([1000, 1200, 1200]);
  });
});

describe('upcomingChange', () => {
  it('is the first month after the given one with other terms', () => {
    const b = rent(change('2027-03', 1200), change('2027-05', 1300));
    expect(upcomingChange(b, m('2027-01'))).toEqual({ from: '2027-03', amount: 1200, dueDay: 5 });
    expect(upcomingChange(b, m('2027-03'))).toEqual({ from: '2027-05', amount: 1300, dueDay: 5 });
    expect(upcomingChange(b, m('2027-05'))).toBeNull();
  });
  it('ignores a scheduled change that a later one took back', () => {
    expect(upcomingChange(rent(change('2027-03', 1200), change('2027-03', 1000)), m('2027-01'))).toBeNull();
    expect(upcomingChange(rent(), m('2027-01'))).toBeNull();
  });
});
