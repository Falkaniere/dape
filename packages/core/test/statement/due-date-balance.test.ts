import { describe, expect, it } from 'vitest';
import { ppm } from '../../src/types/brands';
import type { Snapshot } from '../../src/projection/snapshot';
import { dueDateBalance } from '../../src/statement/due-date-balance';
import { R, checkingAccount, creditCard, d, snapshotEmpty, tx } from '../projection/helpers';

const today = d('2027-01-13');
const bill = (id: string, dueDay: number, amount: number) => ({ id, description: id, amount: R(amount), recurrence: 'monthly' as const, dueDay, dueMonth: null, start: d('2027-01-01'), end: null });
const income = (day: number) => ({ id: 'i', type: 'fixed' as const, amount: R(5000), floor: null, day, referenceMonth: null, start: d('2026-01-01'), end: null });
const base = (over: Partial<Snapshot> = {}): Snapshot => ({
  ...snapshotEmpty(), accounts: [checkingAccount()], cards: [creditCard()], reportedBalances: [{ accountId: 'cc', debtId: null, date: today, amount: R(1000) }], ...over,
});
/** Balance right after the statement of February leaves, starting that month with 1000. */
const february = (s: Snapshot, estimate = 0) => dueDateBalance(s, today, { dueAt: d('2027-02-05'), monthStart: R(1000), statementEstimate: R(estimate), debtPayments: R(100) });

describe('dueDateBalance', () => {
  it('counts only the income and the bills up to that day', () => {
    expect(february(base({ incomes: [income(5)], bills: [bill('a', 3, 200), bill('b', 20, 999)] }))).toBe(5800);
    expect(february(base({ incomes: [income(6)] }))).toBe(1000);
  });
  it('takes out the statement and what is still estimated for it', () => {
    expect(february(base({ transactions: [tx('t', { cardId: 'card', date: d('2027-01-10'), amount: R(700) })] }), 50)).toBe(250);
  });
  it('a planned debt payment counts from its day on, up to what leaves in the month', () => {
    const debt = (dueDay: number | null) => base({ debts: [{ id: 'x', description: 'x', rate: ppm(0), plannedPayment: R(500), dueDay, priority: 1, paidOffAt: null }] });
    expect(february(debt(5))).toBe(900);
    expect(february(debt(9))).toBe(1000);
    expect(february(debt(null))).toBe(1000);
  });
  it('a debt already paid this month is in the balance of today and does not leave again', () => {
    const s = base({
      debts: [{ id: 'x', description: 'x', rate: ppm(0), plannedPayment: R(500), dueDay: 5, priority: 1, paidOffAt: null }],
      transactions: [tx('p', { type: 'debt_payment', accountId: 'cc', debtId: 'x', date: d('2027-01-05'), amount: R(500) })],
    });
    expect(dueDateBalance(s, today, { dueAt: d('2027-01-25'), monthStart: R(1000), statementEstimate: R(0), debtPayments: R(500) })).toBe(1000);
  });
  it('a debt payment already scheduled up to that day leaves once', () => {
    const s = base({
      debts: [{ id: 'x', description: 'x', rate: ppm(0), plannedPayment: R(500), dueDay: 5, priority: 1, paidOffAt: null }],
      transactions: [tx('p', { type: 'debt_payment', accountId: 'cc', debtId: 'x', date: d('2027-01-20'), amount: R(500) })],
    });
    expect(dueDateBalance(s, today, { dueAt: d('2027-01-25'), monthStart: R(1000), statementEstimate: R(0), debtPayments: R(500) })).toBe(500);
  });
  it('in the current month, what is before the reported balance is already in it', () => {
    const s = base({ incomes: [income(5)], bills: [bill('late', 10, 200)], transactions: [tx('old', { accountId: 'cc', date: d('2027-01-12'), amount: R(7) })] });
    expect(dueDateBalance(s, today, { dueAt: d('2027-01-25'), monthStart: R(1000), statementEstimate: R(0), debtPayments: R(0) })).toBe(800);
  });
});
