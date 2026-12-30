import { describe, expect, it } from 'vitest';
import { statementDefaultDates } from '../../src/calendar/purchase-statement';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import type { Snapshot, TransactionSnapshot } from '../../src/projection/snapshot';
import { cardDaysCorrection } from '../../src/statement/card-days-correction';
import { R, c, checkingAccount, creditCard, d, installment, snapshotEmpty, tx } from '../projection/helpers';

const TODAY = d('2027-01-13');
const OLD = { closingDay: 25, dueDay: 5 };
const holidays = nationalBankHolidays;
const stored = (month: string, days = OLD) => ({ id: month, cardId: 'card', referenceMonth: c(month), ...statementDefaultDates(c(month), days, holidays(Number(month.slice(0, 4)))), reportedTotal: null });
const purchase = (id: string, date: string, over: Partial<TransactionSnapshot> = {}) => tx(id, { cardId: 'card', date: d(date), amount: R(1000), ...over });
const snapshot = (over: Partial<Snapshot>): Snapshot => ({ ...snapshotEmpty(), accounts: [checkingAccount()], cards: [creditCard()], ...over });
const correct = (s: Snapshot, days = { closingDay: 10, dueDay: 20 }) => {
  const r = cardDaysCorrection(s, 'card', days, TODAY, holidays);
  if (!r.ok) throw new Error('refused');
  return r.value;
};

describe('cardDaysCorrection', () => {
  it('places each purchase by its date, with the new days', () => {
    // Old: both are on the statement due in February. New: closes on the 10th and is due on the 20th of the same month.
    const s = snapshot({ statements: [stored('2027-02')], transactions: [purchase('a', '2027-01-08'), purchase('b', '2027-01-11')], installments: [installment('a', 1, 1, 1000, c('2027-02')), installment('b', 1, 1, 1000, c('2027-02'))] });
    expect(correct(s)).toEqual({
      statements: [{ id: '2027-02', closesAt: '2027-02-10', dueAt: '2027-02-22' }],
      moves: [{ transactionId: 'a', number: 1, referenceMonth: '2027-01' }],
      newStatements: [{ referenceMonth: '2027-01', closesAt: '2027-01-10', dueAt: '2027-01-20' }],
    });
  });
  it('the later installments move along', () => {
    const s = snapshot({
      statements: ['2027-02', '2027-03'].map((m) => stored(m)), transactions: [purchase('tv', '2027-01-08', { nInstallments: 2, amount: R(2000) })],
      installments: [installment('tv', 2, 2, 1000, c('2027-03')), installment('tv', 1, 2, 1000, c('2027-02'))],
    });
    expect(correct(s).moves).toEqual([{ transactionId: 'tv', number: 1, referenceMonth: '2027-01' }, { transactionId: 'tv', number: 2, referenceMonth: '2027-02' }]);
  });
  it('only the due day: the purchases stay and the due date moves', () => {
    const s = snapshot({ statements: [stored('2027-02')], transactions: [purchase('a', '2027-01-08')], installments: [installment('a', 1, 1, 1000, c('2027-02'))] });
    expect(correct(s, { closingDay: 25, dueDay: 8 })).toEqual({ statements: [{ id: '2027-02', closesAt: '2027-01-25', dueAt: '2027-02-10' }], moves: [], newStatements: [] });
  });
  it('the same days change nothing', () => {
    const s = snapshot({ statements: [stored('2027-02')], transactions: [purchase('a', '2027-01-08')], installments: [installment('a', 1, 1, 1000, c('2027-02'))] });
    expect(correct(s, OLD)).toEqual({ statements: [], moves: [], newStatements: [] });
  });
  it('keeps the month the bank printed, and one that did not come from the date', () => {
    const s = snapshot({
      statements: ['2027-02', '2027-03'].map((m) => stored(m)), transactions: [purchase('read', '2027-01-08', { source: 'pdf' }), purchase('chosen', '2027-01-08')],
      installments: [installment('read', 1, 1, 1000, c('2027-02')), installment('chosen', 1, 1, 1000, c('2027-03'))],
    });
    expect(correct(s).moves).toEqual([]);
  });
  it('a paid statement keeps its dates and its purchases, and receives no other', () => {
    const paid = tx('pay', { type: 'statement_payment', accountId: 'cc', statementId: '2026-12', date: d('2026-12-07'), amount: R(1000) });
    const s = snapshot({
      statements: ['2026-12', '2027-01'].map((m) => stored(m)), transactions: [purchase('old', '2026-11-20'), purchase('next', '2026-12-08'), paid],
      installments: [installment('old', 1, 1, 1000, c('2026-12')), installment('next', 1, 1, 1000, c('2027-01'))],
    });
    // By date alone, `next` would be on the December statement, already paid.
    expect(correct(s)).toEqual({ statements: [{ id: '2027-01', closesAt: '2027-01-10', dueAt: '2027-01-20' }], moves: [], newStatements: [] });
  });
  it('is refused when the open statement would be one already paid', () => {
    const paid = tx('pay', { type: 'statement_payment', accountId: 'cc', statementId: '2027-01', date: d('2027-01-05'), amount: R(1000) });
    const s = snapshot({ statements: [stored('2027-01')], transactions: [purchase('old', '2026-12-20'), paid], installments: [installment('old', 1, 1, 1000, c('2027-01'))] });
    expect(cardDaysCorrection(s, 'card', { closingDay: 25, dueDay: 28 }, TODAY, holidays)).toEqual({ ok: false, error: { type: 'paid_statement', referenceMonth: '2027-01' } });
  });
  it('correcting it back restores every month', () => {
    const s = snapshot({ statements: [stored('2027-02')], transactions: [purchase('a', '2027-01-08')], installments: [installment('a', 1, 1, 1000, c('2027-02'))] });
    const days = { closingDay: 10, dueDay: 20 };
    const there = correct(s, days);
    const moved: Snapshot = {
      ...s, cards: [creditCard('card', days)], statements: ['2027-01', '2027-02'].map((m) => stored(m, days)),
      installments: s.installments.map((i) => ({ ...i, referenceMonth: there.moves[0]!.referenceMonth })),
    };
    expect(correct(moved, OLD).moves).toEqual([{ transactionId: 'a', number: 1, referenceMonth: '2027-02' }]);
  });
  it('is only of that card, which has to exist', () => {
    const s = snapshot({ cards: [creditCard(), creditCard('other')], statements: [{ ...stored('2027-02'), cardId: 'other' }], transactions: [purchase('a', '2027-01-08', { cardId: 'other' })], installments: [installment('a', 1, 1, 1000, c('2027-02'))] });
    expect(correct(s)).toEqual({ statements: [], moves: [], newStatements: [] });
    expect(() => cardDaysCorrection(s, 'gone', OLD, TODAY, holidays)).toThrow();
  });

  const refusal = (s: Snapshot, days = { closingDay: 10, dueDay: 20 }) => {
    const r = cardDaysCorrection(s, 'card', days, TODAY, holidays);
    return r.ok ? null : r.error;
  };
  const payment = (statementId: string, date: string, amount = 1000) => tx('pay', { type: 'statement_payment', accountId: 'cc', statementId, date: d(date), amount: R(amount) });
  const refund = (of: string, date: string, amount = 1000) => tx('refund', { type: 'reversal', reversedId: of, cardId: 'card', date: d(date), amount: R(amount) });

  it.each([1000, 300])('is refused when a statement with a payment before its closing would lose purchases (paid %i)', (amount) => {
    const s = snapshot({ statements: [stored('2027-02')], transactions: [purchase('a', '2027-01-08'), payment('2027-02', '2027-01-12', amount)], installments: [installment('a', 1, 1, 1000, c('2027-02'))] });
    expect(refusal(s)).toEqual({ type: 'recorded_payment', referenceMonth: '2027-02' });
    // With nothing leaving or entering, the payment is not in the way.
    expect(refusal(s, { closingDay: 25, dueDay: 8 })).toBeNull();
  });
  it('is refused when a refund would leave the statement of a purchase that stays', () => {
    const s = snapshot({ statements: [stored('2027-02')], transactions: [purchase('a', '2027-01-08', { source: 'pdf' }), refund('a', '2027-01-09')], installments: [installment('a', 1, 1, 1000, c('2027-02'))] });
    expect(refusal(s)).toEqual({ type: 'refund', referenceMonth: '2027-02' });
  });
  it('is refused when a refund would leave a paid statement', () => {
    const s = snapshot({
      statements: ['2026-12', '2027-01'].map((m) => stored(m)), transactions: [purchase('a', '2026-11-20'), refund('a', '2026-12-08', 200), payment('2027-01', '2027-01-05', 800)],
      installments: [installment('a', 1, 1, 1000, c('2026-12'))],
    });
    // January keeps its dates, but December would now close on the 10th and take the refund.
    expect(refusal(s)).toEqual({ type: 'recorded_payment', referenceMonth: '2027-01' });
  });
  it('a refund that goes with its purchase is not in the way', () => {
    const s = snapshot({ statements: [stored('2027-02')], transactions: [purchase('a', '2027-01-08'), refund('a', '2027-01-09')], installments: [installment('a', 1, 1, 1000, c('2027-02'))] });
    expect(correct(s).moves).toHaveLength(1);
  });
  it('a purchase whose statement came printed with it stays', () => {
    const s = snapshot({ statements: [stored('2027-02')], transactions: [purchase('a', '2027-01-08', { source: 'photo' })], installments: [installment('a', 1, 1, 1000, c('2027-02'))] });
    expect(correct(s).moves).toHaveLength(1);
    expect(cardDaysCorrection(s, 'card', { closingDay: 10, dueDay: 20 }, TODAY, holidays, new Set(['a']))).toMatchObject({ value: { moves: [] } });
  });
  it('a plan registered midway moves too', () => {
    const s = snapshot({ statements: [stored('2027-02')], transactions: [purchase('a', '2026-12-08', { nInstallments: 3 })], installments: [installment('a', 2, 3, 1000, c('2027-02')), installment('a', 3, 3, 1000, c('2027-03'))] });
    expect(correct(s).moves.map((m) => m.referenceMonth)).toEqual(['2027-01', '2027-02']);
  });
  it('an installment that would reach a paid statement keeps the whole purchase where it is', () => {
    const s = snapshot({
      statements: ['2026-12', '2027-01', '2027-02'].map((m) => stored(m)), transactions: [purchase('a', '2026-12-28', { nInstallments: 2 }), payment('2027-01', '2027-01-05')],
      installments: [installment('a', 1, 2, 500, c('2027-02')), installment('a', 2, 2, 500, c('2027-03'))],
    });
    expect(correct(s, { closingDay: 30, dueDay: 5 }).moves).toEqual([]);
  });
  it('on the closing day it is already the next statement; the 31st in February and the turn of the year', () => {
    const one = (date: string, month: string) => snapshot({ statements: [stored(month)], transactions: [purchase('a', date, { counterpart: 'Ana' })], installments: [installment('a', 1, 1, 1000, c(month))] });
    expect(correct(one('2027-01-09', '2027-02')).moves).toMatchObject([{ referenceMonth: '2027-01' }]);
    expect(correct(one('2027-01-10', '2027-02')).moves).toEqual([]);
    expect(correct(one('2027-02-27', '2027-04'), { closingDay: 31, dueDay: 5 }).moves).toMatchObject([{ referenceMonth: '2027-03' }]);
    expect(correct(one('2027-02-28', '2027-04'), { closingDay: 31, dueDay: 5 }).moves).toEqual([]);
    expect(correct(one('2026-12-08', '2027-01')).moves).toMatchObject([{ referenceMonth: '2026-12' }]);
  });
});
