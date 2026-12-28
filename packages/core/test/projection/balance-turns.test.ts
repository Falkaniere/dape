import { describe, expect, it } from 'vitest';
import { balanceTurns } from '../../src/projection/balance-turns';
import { addMonths } from '../../src/calendar/dates';
import { R, c } from './helpers';

const turns = (balances: number[], negativeNow = false) => {
  const t = balanceTurns(balances.map((b, i) => ({ referenceMonth: addMonths(c('2027-01'), i), endBalance: R(b) })), negativeNow);
  return [t.runsOut, t.recovers, t.runsOutAgain];
};

describe('balanceTurns', () => {
  it('runs out and comes back', () => expect(turns([815, -1000, -1318, 918])).toEqual(['2027-02', '2027-04', null]));
  it('never below zero, or never back', () => {
    expect(turns([10, 0, 5])).toEqual([null, null, null]);
    expect(turns([10, -5, -6])).toEqual(['2027-02', null, null]);
  });
  it('comes back and runs out again, whichever fall is the deepest', () => {
    expect(turns([10, -5, 100, 20, -50])).toEqual(['2027-02', '2027-03', '2027-05']);
    expect(turns([10, -50, 20, -10])).toEqual(['2027-02', '2027-03', '2027-04']);
    expect(turns([10, -50, 30, -100, -20, 20])).toEqual(['2027-02', '2027-03', '2027-04']);
  });
  it('already negative: nothing to run out, only when it comes back', () => {
    expect(turns([-10, -5, 3], true)).toEqual([null, '2027-03', null]);
    expect(turns([5, -5], true)).toEqual([null, '2027-01', '2027-02']);
    expect(turns([-5, -5], true)).toEqual([null, null, null]);
  });
});
