import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { referenceMonth, civilDate } from '../../src/types/brands';
import {
  compareDates,
  referenceMonthOf,
  fromEpochDays,
  weekDay,
  daysInMonth,
  remainingDaysInMonth,
  toEpochDays,
  firstDay,
  addDays,
  addMonths,
  lastDay,
  lastValidDay,
} from '../../src/calendar/dates';

const d = civilDate;
const c = referenceMonth;

describe('epoch', () => {
  it('2026-12-17 = 20804', () => expect(toEpochDays(d('2026-12-17'))).toBe(20804));
  it('2028-02-29 = 21243', () => expect(toEpochDays(d('2028-02-29'))).toBe(21243));
  it('1970-01-01 = 0', () => expect(toEpochDays(d('1970-01-01'))).toBe(0));
  it('ida e volta (propriedade)', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -30000, max: 60000 }), (n) => toEpochDays(fromEpochDays(n)) === n),
      { numRuns: 1000 },
    );
  });
});

describe('weekday', () => {
  it('2025-05-31 is a Saturday', () => expect(weekDay(d('2025-05-31'))).toBe(6));
  it('2026-12-17 is a Thursday', () => expect(weekDay(d('2026-12-17'))).toBe(4));
  it('1970-01-01 is a Thursday', () => expect(weekDay(d('1970-01-01'))).toBe(4));
  it('Sunday is 0', () => expect(weekDay(d('2027-01-03'))).toBe(0));
});

describe('somarDias e comparar', () => {
  it('crosses the month', () => expect(addDays(d('2027-01-30'), 3)).toBe('2027-02-02'));
  it('negative', () => expect(addDays(d('2027-03-01'), -1)).toBe('2027-02-28'));
  it('compare', () => {
    expect(compareDates(d('2027-01-01'), d('2027-01-02'))).toBe(-1);
    expect(compareDates(d('2027-01-02'), d('2027-01-02'))).toBe(0);
    expect(compareDates(d('2027-01-03'), d('2027-01-02'))).toBe(1);
  });
});

describe('reference months', () => {
  it('referenceMonthOf', () => expect(referenceMonthOf(d('2027-03-15'))).toBe('2027-03'));
  it('somarMeses vira o ano', () => expect(addMonths(c('2026-12'), 1)).toBe('2027-01'));
  it('somarMeses negativo', () => expect(addMonths(c('2027-01'), -1)).toBe('2026-12'));
  it('somarMeses 12', () => expect(addMonths(c('2027-05'), 12)).toBe('2028-05'));
  it('daysInMonth', () => {
    expect(daysInMonth(c('2027-02'))).toBe(28);
    expect(daysInMonth(c('2028-02'))).toBe(29);
    expect(daysInMonth(c('2027-04'))).toBe(30);
    expect(daysInMonth(c('2027-01'))).toBe(31);
  });
  it('first and last day', () => {
    expect(firstDay(c('2027-02'))).toBe('2027-02-01');
    expect(lastDay(c('2028-02'))).toBe('2028-02-29');
  });
  it('lastValidDay caps at the end of the month', () => {
    expect(lastValidDay(c('2027-02'), 30)).toBe('2027-02-28');
    expect(lastValidDay(c('2028-02'), 30)).toBe('2028-02-29');
    expect(lastValidDay(c('2027-04'), 31)).toBe('2027-04-30');
    expect(lastValidDay(c('2027-01'), 10)).toBe('2027-01-10');
  });
  it('diasRestantesNoMes inclui hoje', () => {
    expect(remainingDaysInMonth(d('2027-01-01'))).toBe(31);
    expect(remainingDaysInMonth(d('2027-02-28'))).toBe(1);
  });
});
