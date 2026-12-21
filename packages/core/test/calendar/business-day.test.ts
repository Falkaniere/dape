import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { dateCivil } from '../../src/types/brands';
import { holidaysBankingNational } from '../../src/calendar/holidays';
import { adjustForBusinessDay } from '../../src/calendar/business-day';
import { daysEpoch, weekDay, forDaysEpoch, compareDates } from '../../src/calendar/dates';

const d = dateCivil;

describe('adjustForBusinessDay', () => {
  it('Saturday goes to Monday and changes the month', () => {
    expect(adjustForBusinessDay(d('2025-05-31'), holidaysBankingNational(2025))).toBe('2025-06-02');
  });
  it('2027-11-20 (Saturday, holiday) goes to 2027-11-22', () => {
    expect(adjustForBusinessDay(d('2027-11-20'), holidaysBankingNational(2027))).toBe('2027-11-22');
  });
  it('an ordinary business day does not change', () => {
    expect(adjustForBusinessDay(d('2027-03-10'), holidaysBankingNational(2027))).toBe('2027-03-10');
  });
  it('a weekday holiday moves forward', () => {
    expect(adjustForBusinessDay(d('2027-02-08'), holidaysBankingNational(2027))).toBe('2027-02-10');
  });

  it('property: >= input, a business day, at most 5 days away', async () => {
    const start = forDaysEpoch(d('2027-01-01'));
    const end = forDaysEpoch(d('2027-12-20'));
    const f = holidaysBankingNational(2027);
    await fc.assert(
      fc.property(fc.integer({ min: start, max: end }), (n) => {
        const input = daysEpoch(n);
        const output = adjustForBusinessDay(input, f);
        const dow = weekDay(output);
        return (
          compareDates(output, input) >= 0 &&
          dow !== 0 &&
          dow !== 6 &&
          !f.has(output) &&
          forDaysEpoch(output) - n <= 5
        );
      }),
      { numRuns: 1000 },
    );
  });
});
