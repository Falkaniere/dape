import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { civilDate } from '../../src/types/brands';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { adjustForBusinessDay } from '../../src/calendar/business-day';
import { fromEpochDays, weekDay, toEpochDays, compareDates } from '../../src/calendar/dates';

const d = civilDate;

describe('adjustForBusinessDay', () => {
  it('Saturday goes to Monday and changes the month', () => {
    expect(adjustForBusinessDay(d('2025-05-31'), nationalBankHolidays(2025))).toBe('2025-06-02');
  });
  it('20/11/2027 (Saturday, holiday) goes to 22/11', () => {
    expect(adjustForBusinessDay(d('2027-11-20'), nationalBankHolidays(2027))).toBe('2027-11-22');
  });
  it('a regular business day does not change', () => {
    expect(adjustForBusinessDay(d('2027-03-10'), nationalBankHolidays(2027))).toBe('2027-03-10');
  });
  it('a weekday holiday moves forward', () => {
    expect(adjustForBusinessDay(d('2027-02-08'), nationalBankHolidays(2027))).toBe('2027-02-10');
  });

  it('property: >= input, a business day, at most 5 days away', async () => {
    const start = toEpochDays(d('2027-01-01'));
    const end = toEpochDays(d('2027-12-20'));
    const f = nationalBankHolidays(2027);
    await fc.assert(
      fc.property(fc.integer({ min: start, max: end }), (n) => {
        const input = fromEpochDays(n);
        const output = adjustForBusinessDay(input, f);
        const dow = weekDay(output);
        return (
          compareDates(output, input) >= 0 &&
          dow !== 0 &&
          dow !== 6 &&
          !f.has(output) &&
          toEpochDays(output) - n <= 5
        );
      }),
      { numRuns: 1000 },
    );
  });
});
