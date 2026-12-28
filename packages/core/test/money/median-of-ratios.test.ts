import { describe, expect, it } from 'vitest';
import { medianOfRatios } from '../../src/money/median-of-ratios';
import { R } from '../projection/helpers';

const r = (amount: number, days: number) => ({ amount: R(amount), days });

describe('medianOfRatios', () => {
  it('takes the middle amount per day, whatever the order, and multiplies it by the days', () => {
    expect(medianOfRatios([r(3000, 30), r(100, 1), r(6200, 31)], 12)).toBe(1200);
    expect(medianOfRatios([r(9000, 30), r(3100, 31), r(6000, 30)], 12)).toBe(2400);
  });
  it('compares by day, not by total', () => expect(medianOfRatios([r(1000, 10), r(1500, 30), r(1200, 20)], 1)).toBe(60));
  it('with two, averages them; with one, uses it', () => {
    expect(medianOfRatios([r(100, 1), r(300, 1)], 2)).toBe(400);
    expect(medianOfRatios([r(208000, 31)], 12)).toBe(80516);
  });
  it('rounds half up, only at the end', () => {
    expect(medianOfRatios([r(1, 2)], 1)).toBe(1);
    expect(medianOfRatios([r(1, 3)], 1)).toBe(0);
    expect(medianOfRatios([r(1, 3)], 3)).toBe(1);
  });
  it('without ratios or days there is nothing to say', () => {
    expect(medianOfRatios([], 12)).toBeNull();
    expect(medianOfRatios([r(1, 3)], 0)).toBe(0);
  });
});
