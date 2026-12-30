import { describe, expect, it } from 'vitest';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import type { Snapshot } from '../../src/projection/snapshot';
import { openStatement, payingIncome, statementCycle } from '../../src/statement/open-statement';
import { R, c, creditCard, d, snapshotEmpty } from '../projection/helpers';

const s: Snapshot = { ...snapshotEmpty(), cards: [creditCard()] };
const salary = (day: number, over = {}) => ({ id: `i${day}`, type: 'fixed' as const, amount: R(848800), floor: null, day, referenceMonth: null, start: d('2026-01-01'), end: null, ...over });

describe('openStatement', () => {
  it('says when it closes, when it is due and how many days are left', () => {
    expect(openStatement(s, creditCard(), d('2027-01-13'), nationalBankHolidays)).toEqual({
      cardId: 'card', referenceMonth: '2027-02', closesAt: '2027-01-25', dueAt: '2027-02-05', statementId: null, daysToClose: 12,
    });
  });
  it('is still open the day before the closing; on the closing day the next one is', () => {
    expect(openStatement(s, creditCard(), d('2027-01-24'), nationalBankHolidays)).toMatchObject({ referenceMonth: '2027-02', daysToClose: 1 });
    expect(openStatement(s, creditCard(), d('2027-01-25'), nationalBankHolidays)).toMatchObject({ referenceMonth: '2027-03', closesAt: '2027-02-25', daysToClose: 31 });
  });
  it('after an early closing the next one is open', () => {
    const early = { id: 'f', cardId: 'card', referenceMonth: c('2027-02'), closesAt: d('2027-01-12'), dueAt: d('2027-02-05'), reportedTotal: null };
    expect(openStatement({ ...s, statements: [early] }, creditCard(), d('2027-01-13'), nationalBankHolidays)).toMatchObject({ referenceMonth: '2027-03', closesAt: '2027-02-25' });
  });
});

describe('statementCycle', () => {
  it('goes from the previous closing day to the day before the closing', () => {
    expect(statementCycle(s, creditCard(), c('2027-02'), nationalBankHolidays)).toEqual({ opensAt: '2026-12-25', endsAt: '2027-01-24', days: 31 });
  });
  it('gets longer when the previous one closed early', () => {
    const early = { id: 'f', cardId: 'card', referenceMonth: c('2027-02'), closesAt: d('2027-01-20'), dueAt: d('2027-02-05'), reportedTotal: null };
    expect(statementCycle({ ...s, statements: [early] }, creditCard(), c('2027-03'), nationalBankHolidays)).toEqual({ opensAt: '2027-01-20', endsAt: '2027-02-24', days: 36 });
  });
});

describe('payingIncome', () => {
  it('is the last income up to the due date, that day included', () => {
    expect(payingIncome({ ...s, incomes: [salary(5)] }, d('2027-02-05'))).toEqual({ incomeId: 'i5', date: '2027-02-05', amount: 848800 });
  });
  it('is the one of the previous month when the salary arrives after the due date', () => {
    expect(payingIncome({ ...s, incomes: [salary(10)] }, d('2027-02-05'))).toMatchObject({ date: '2027-01-10' });
  });
  it('on the same day, the largest one', () => {
    expect(payingIncome({ ...s, incomes: [salary(5, { id: 'small', amount: R(100) }), salary(5)] }, d('2027-02-05'))).toMatchObject({ incomeId: 'i5' });
  });
  it('is null without an income', () => expect(payingIncome(s, d('2027-02-05'))).toBeNull());
});
