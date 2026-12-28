import { describe, expect, it } from 'vitest';
import { cents, referenceMonth, civilDate } from '../../src/types/brands';
import { monthReceivables } from '../../src/occurrences/receivables';

const c = referenceMonth;

describe('monthReceivables', () => {
  it('only enters with an amount and agreed date in the month', () => {
    const items = [
      { id: 'a', transactionId: 'purchase', amount: cents(5000), combinedDate: civilDate('2027-02-10'), paidOffAt: null },
      { id: 'b', transactionId: 'purchase', amount: cents(5000), combinedDate: null, paidOffAt: null },
      { id: 'c', transactionId: 'purchase', amount: null, combinedDate: civilDate('2027-02-10'), paidOffAt: null },
      { id: 'd', transactionId: 'purchase', amount: cents(5000), combinedDate: civilDate('2027-03-10'), paidOffAt: null },
    ];
    expect(monthReceivables(items, c('2027-02'))).toEqual([{ id: 'a', amount: 5000, date: '2027-02-10' }]);
  });
  it('a settled item is ignored', () => {
    const items = [{ id: 'a', transactionId: 'purchase', amount: cents(5000), combinedDate: civilDate('2027-02-10'), paidOffAt: civilDate('2027-02-09') }];
    expect(monthReceivables(items, c('2027-02'))).toEqual([]);
  });
});
