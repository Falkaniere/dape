import { describe, expect, it } from 'vitest';
import { cents, period, dateCivil } from '../../src/types/brands';
import { monthReceivable } from '../../src/occurrences/receivable';

const c = period;

describe('monthReceivable', () => {
  it('only enters with a value and an agreed date in the month', () => {
    const items = [
      { id: 'a', value: cents(5000), dateCombined: dateCivil('2027-02-10'), settledAt: null },
      { id: 'b', value: cents(5000), dateCombined: null, settledAt: null },
      { id: 'c', value: null, dateCombined: dateCivil('2027-02-10'), settledAt: null },
      { id: 'd', value: cents(5000), dateCombined: dateCivil('2027-03-10'), settledAt: null },
    ];
    expect(monthReceivable(items, c('2027-02'))).toEqual([{ id: 'a', value: 5000, date: '2027-02-10' }]);
  });
  it('a settled item is ignored', () => {
    const items = [{ id: 'a', value: cents(5000), dateCombined: dateCivil('2027-02-10'), settledAt: dateCivil('2027-02-09') }];
    expect(monthReceivable(items, c('2027-02'))).toEqual([]);
  });
});
