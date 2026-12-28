import { describe, expect, it } from 'vitest';
import { advanceDebtMonth, debtSchedule, realDebtPayments } from '../../src/projection/debt-schedule';
import type { DebtSnapshot, Snapshot } from '../../src/projection/snapshot';
import { ppm } from '../../src/types/brands';
import { R, d, snapshotEmpty, tx } from './helpers';

const today = d('2027-01-13');
const debt: DebtSnapshot = { id: 'debt', description: 'Cheque especial', rate: ppm(80_000), plannedPayment: R(30000), dueDay: 10, priority: 1, paidOffAt: null };
const owing = (amount: number, over: Partial<Snapshot> = {}): Snapshot => ({
  ...snapshotEmpty(), debts: [debt], reportedBalances: [{ accountId: null, debtId: 'debt', date: d('2027-01-01'), amount: R(amount) }], ...over,
});
const payment = (date: string, amount: number) => tx(`pay-${date}`, { type: 'debt_payment', accountId: 'cc', debtId: 'debt', date: d(date), amount: R(amount) });

describe('debt schedule', () => {
  it('interest, then the planned payment, until the debt ends', () => {
    // 1000 → 1080−300 = 780 → 842,40−300 = 542,40 → 585,79−300 = 285,79 → 308,65−300 = 8,65 → 9,34
    expect(debtSchedule(owing(100000), debt, today, 600)?.map((m) => [m.referenceMonth, m.planned, m.balance])).toEqual([
      ['2027-01', 30000, 78000], ['2027-02', 30000, 54240], ['2027-03', 30000, 28579], ['2027-04', 30000, 865], ['2027-05', 934, 0],
    ]);
  });
  it('a debt smaller than the payment is asked once, with the interest', () => {
    expect(debtSchedule(owing(10000), debt, today, 12)).toMatchObject([{ planned: 10800, balance: 0 }]);
  });
  it('what was already paid this month is not asked again', () => {
    const s = owing(100000, { transactions: [payment('2027-01-10', 30000)] });
    expect(debtSchedule(s, debt, today, 2)).toMatchObject([{ planned: 0 }, { planned: 30000 }]);
  });
  it('without a rate there is no interest; without a balance or a plan there is no schedule', () => {
    expect(debtSchedule(owing(10000), { ...debt, rate: null }, today, 12)).toMatchObject([{ planned: 10000, balance: 0 }]);
    expect(debtSchedule(owing(10000), { ...debt, plannedPayment: null }, today, 12)).toBeNull();
    expect(debtSchedule(snapshotEmpty(), debt, today, 12)).toBeNull();
  });
  it('stops at the given months when the debt never ends, without leaving the safe range', () => {
    const s = debtSchedule(owing(1000000), debt, today, 600);
    expect(s).toHaveLength(600);
    expect(Number.isSafeInteger(s?.at(-1)?.balance)).toBe(true);
  });
  it('a payment dated ahead lowers the balance in its month', () => {
    const s = owing(100000, { transactions: [payment('2027-01-20', 10000), payment('2027-01-05', 5000)] });
    expect(realDebtPayments(s, today).get('debt|2027-01')).toEqual({ month: 15000, future: 10000 });
    expect(advanceDebtMonth({ balance: 100000, rate: ppm(80_000), planned: 30000 }, { month: 15000, future: 10000 })).toEqual({ interest: 8000, plannedDue: 15000, balance: 83000 });
  });
});
