import { describe, expect, it } from 'vitest';
import { cents, civilDate, referenceMonth } from '@dape/core';
import type { Ppm, Snapshot } from '@dape/core';
import { getBills, nextBill } from '@/server/use-cases/bills/get-bills';
import { tx } from '../../../../../../packages/core/test/projection/helpers';
import { TODAY, briefSnapshot, reais } from '../../../../../../packages/core/test/reference/brief-snapshot';

const debt = (over = {}) => ({ id: 'd', description: 'Cheque especial', rate: 100_000 as Ppm, plannedPayment: reais(300), dueDay: 10, priority: 1, paidOffAt: null, ...over });
const withDebt = (over = {}, balance = 1000): Snapshot => ({
  ...briefSnapshot, debts: [debt(over)], reportedBalances: [...briefSnapshot.reportedBalances, { accountId: null, debtId: 'd', date: civilDate('2027-01-02'), amount: reais(balance) }],
});

describe('getBills', () => {
  it('brings the months around today, the accounts with the day of their balance and the installments', () => {
    const b = getBills(briefSnapshot, TODAY);
    expect([b.previous, b.current, b.next].map((m) => m.referenceMonth)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(b.current.unpaidTotal).toBe(reais(430));
    expect(b.accounts[0]).toMatchObject({ id: 'cc', balanceDate: TODAY });
    expect(b.installments).toMatchObject({ remainingAmount: reais(5352), relief: { referenceMonth: '2027-06', amount: reais(848) } });
    expect(b.installments.ranges).toHaveLength(2);
  });
  it('a debt: a month of interest and when the planned payment ends it, counting from this month', () => {
    // 1000 → 1100−300=800 → 880−300=580 → 638−300=338 → 371,80−300=71,80 → 78,98 paid: 5 payments, January to May
    expect(getBills(withDebt(), TODAY).debts).toEqual([{
      id: 'd', name: 'Cheque especial', balance: reais(1000), balanceDate: '2027-01-02', rate: 100_000, monthInterest: reais(100), plannedPayment: reais(300), endsAt: '2027-05', neverEnds: false,
    }]);
  });
  it('a debt whose payment does not cover the interest never ends; without a rate nothing is said', () => {
    expect(getBills(withDebt({ plannedPayment: reais(100) }), TODAY).debts[0]).toMatchObject({ endsAt: null, neverEnds: true });
    expect(getBills(withDebt({ rate: null }), TODAY).debts[0]).toMatchObject({ monthInterest: null, endsAt: null, neverEnds: false });
  });
  it('recording this month\'s payment does not bring the end nearer than the projection says', () => {
    const paid = withDebt();
    paid.transactions = [...paid.transactions, tx('dp', { type: 'debt_payment', accountId: 'cc', debtId: 'd', date: TODAY, amount: reais(300) })];
    // 700 → 770 (nothing left to pay in January) → 847−300 → 601,70−300 → 331,87−300 → 35,06
    expect(getBills(paid, TODAY).debts[0]).toMatchObject({ balance: reais(700), endsAt: '2027-05' });
  });
  it('paying the suggested amount, with the interest, leaves no negative debt behind', () => {
    const s = withDebt({}, 100);
    expect(getBills(s, TODAY).current.unpaid.find((p) => p.kind === 'debt')?.amount).toBe(reais(110));
    const paid = { ...s, transactions: [...s.transactions, tx('dp', { type: 'debt_payment', accountId: 'cc', debtId: 'd', date: TODAY, amount: reais(110) })] };
    expect(getBills(paid, TODAY).debts).toEqual([]);
    expect(getBills(paid, TODAY).next.unpaid.filter((p) => p.kind === 'debt')).toEqual([]);
  });
  it('a debt already at zero, or paid off, is not listed', () => {
    expect(getBills(withDebt({}, 0), TODAY).debts).toEqual([]);
    expect(getBills(withDebt({ paidOffAt: civilDate('2027-01-01') }), TODAY).debts).toEqual([]);
  });
});

describe('getBills: registered', () => {
  it('has each bill that can still change, with the terms of each month to change from', () => {
    const [rent] = briefSnapshot.bills.filter((b) => b.description === 'Aluguel');
    const changed = { ...rent!, changes: [{ from: referenceMonth('2027-03'), amount: reais(2800), dueDay: 8 }] };
    const over = { ...rent!, id: 'over', recurrence: 'once' as const, start: civilDate('2026-10-01') };
    const [bill, ...others] = getBills({ ...briefSnapshot, bills: [changed, over] }, TODAY).registered;
    expect(others).toEqual([]);
    expect(bill).toMatchObject({ id: rent!.id, name: 'Aluguel' });
    // January is already paid.
    expect(bill!.months.slice(0, 2)).toEqual([{ from: '2027-02', amount: reais(2600), dueDay: 5 }, { from: '2027-03', amount: reais(2800), dueDay: 8 }]);
  });
});

describe('nextBill', () => {
  it('is the oldest unpaid of the month and, with none, the first of the next', () => {
    expect(nextBill(briefSnapshot, TODAY)).toMatchObject({ name: 'Luz', dueAt: '2027-01-15' });
    expect(nextBill(briefSnapshot, civilDate('2027-01-25'))).toMatchObject({ name: 'Luz' });
    const paid = { ...briefSnapshot, bills: briefSnapshot.bills.filter((b) => b.amount > cents(50000)) };
    expect(nextBill(paid, TODAY)).toMatchObject({ name: 'Aluguel', dueAt: '2027-02-05' });
    expect(nextBill({ ...briefSnapshot, bills: [] }, TODAY)).toBeNull();
  });
});
