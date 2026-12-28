import { describe, expect, it } from 'vitest';
import { outlookMarks } from '../../src/projection/outlook-marks';
import { addMonths } from '../../src/calendar/dates';
import { R, c } from './helpers';

const steps = (...balances: number[]) => balances.map((b, i) => ({ referenceMonth: addMonths(c('2027-01'), i), endBalance: R(b) }));

describe('outlookMarks', () => {
  it('when the money runs out, the lowest point and when it is back', () => {
    expect(outlookMarks(steps(815, -1000, -1318, -110, 918))).toEqual({
      runsOut: { referenceMonth: '2027-02', endBalance: -1000 },
      lowest: { referenceMonth: '2027-03', endBalance: -1318 },
      recovers: { referenceMonth: '2027-05', endBalance: 918 },
    });
  });
  it('never negative: no marks', () => expect(outlookMarks(steps(10, 0, 5))).toEqual({ runsOut: null, lowest: null, recovers: null }));
  it('on a tie the first month is the lowest', () => expect(outlookMarks(steps(-5, -5, 0)).lowest?.referenceMonth).toBe('2027-01'));
  it('zero is already back', () => expect(outlookMarks(steps(-5, 0)).recovers?.referenceMonth).toBe('2027-02'));
  it('back means after the lowest point, not between two falls', () => {
    expect(outlookMarks(steps(-5, 3, -9, 1)).recovers?.referenceMonth).toBe('2027-04');
  });
  it('null while it does not come back in the period', () => expect(outlookMarks(steps(1, -5)).recovers).toBeNull());
});
