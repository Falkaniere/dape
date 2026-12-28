import { describe, expect, it } from 'vitest';
import { cents, civilDate, referenceMonth } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { getMonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';

const today = civilDate('2026-12-28');
const start = civilDate('2026-12-27');
const bill = (id: string, dueDay: number) => ({ id, description: id, amount: cents(1000), recurrence: 'monthly' as const, dueDay, dueMonth: null, start, end: null });
const salary = (day: number) => ({ id: 'salary', type: 'fixed' as const, amount: cents(850000), floor: null, day, referenceMonth: null, start, end: null });
const snapshot = (over: Partial<Snapshot> = {}): Snapshot => ({
  accounts: [{ id: 'cc', name: 'Conta', type: 'checking', inCash: true, inPosition: true }],
  reportedBalances: [{ accountId: 'cc', debtId: null, date: civilDate('2026-12-27'), amount: cents(5000) }],
  cards: [], statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [], ...over,
});
const linked = (over: object) => ({ id: 't', type: 'expense', billId: null, incomeId: null, referenceMonth: referenceMonth('2026-12'), totalAmount: cents(1000), date: start, ...over }) as unknown as Snapshot['transactions'][number];

describe('getMonthSettlement', () => {
  it('lists the unpaid bills of the month and the income still expected, with the day each would be recorded', () => {
    expect(getMonthSettlement(snapshot({ bills: [bill('late', 30), bill('rent', 10)], incomes: [salary(30)] }), today)).toEqual({
      balanceDate: '2026-12-27', accountId: 'cc', needsAnswer: true, outdatedBalances: [],
      items: [
        { id: 'rent', type: 'bill', description: 'rent', amount: 1000, date: '2026-12-10', settledOn: '2026-12-10' },
        { id: 'late', type: 'bill', description: 'late', amount: 1000, date: '2026-12-30', settledOn: '2026-12-27' },
        { id: 'salary', type: 'income', description: 'Renda', amount: 850000, date: '2026-12-30', settledOn: '2026-12-27' },
      ],
    });
  });
  it('only a bill due up to the balance needs an answer', () => {
    expect(getMonthSettlement(snapshot({ bills: [bill('late', 30)] }), today)?.needsAnswer).toBe(false);
    expect(getMonthSettlement(snapshot({ incomes: [salary(30)] }), today)?.needsAnswer).toBe(false);
  });
  it('leaves out what is already recorded and the income the balance already has', () => {
    const s = snapshot({ bills: [bill('rent', 10)], incomes: [salary(5)], transactions: [linked({ billId: 'rent' })] });
    expect(getMonthSettlement(s, today)).toBeNull();
    expect(getMonthSettlement(snapshot({ incomes: [salary(30)], transactions: [linked({ type: 'income', incomeId: 'salary' })] }), today)).toBeNull();
  });
  it('a variable income with floor 0 has nothing to record', () => {
    expect(getMonthSettlement(snapshot({ incomes: [{ ...salary(1), type: 'variable', amount: null, floor: cents(0), day: null }] }), today)).toBeNull();
  });
  it('asks nothing without a balance reported in this month, or while an account has none', () => {
    const bills = [bill('rent', 10)];
    expect(getMonthSettlement(snapshot({ bills }), civilDate('2027-01-15'))).toBeNull();
    expect(getMonthSettlement(snapshot({ bills, reportedBalances: [] }), today)).toBeNull();
    const second = { id: 'b', name: 'Outra', type: 'checking' as const, inCash: true, inPosition: true };
    expect(getMonthSettlement(snapshot({ bills, accounts: [...snapshot().accounts, second] }), today)).toBeNull();
  });

  const accounts = [...snapshot().accounts, { id: 'b', name: 'B', type: 'checking' as const, inCash: true, inPosition: true }, { id: 'r', name: 'R', type: 'reserve' as const, inCash: false, inPosition: true }];
  const balancesOn = (first: string, second: string) => [['cc', first], ['b', second]].map(([accountId, date]) => ({ accountId: accountId as string, debtId: null, date: civilDate(date as string), amount: cents(1) }));

  it('with balances of the same day, asks normally and ignores accounts outside the cash', () => {
    const s = snapshot({ bills: [bill('rent', 10)], accounts, reportedBalances: balancesOn('2026-12-27', '2026-12-27') });
    expect(getMonthSettlement(s, today)).toMatchObject({ balanceDate: '2026-12-27', outdatedBalances: [], items: [{ id: 'rent' }] });
  });
  it('with balances of different days, no answer would be safe: asks for the balances of today instead', () => {
    const s = snapshot({ bills: [bill('rent', 10)], accounts, reportedBalances: balancesOn('2026-12-01', '2026-12-28') });
    expect(getMonthSettlement(s, today)).toMatchObject({ needsAnswer: true, items: [], outdatedBalances: [{ id: 'cc', name: 'Conta' }] });
    const both = snapshot({ bills: [bill('rent', 10)], accounts, reportedBalances: balancesOn('2026-12-01', '2026-12-27') });
    expect(getMonthSettlement(both, today)?.outdatedBalances.map((a) => a.id)).toEqual(['cc', 'b']);
  });
  it('a salary that may be in only one of the balances also needs them updated', () => {
    const s = snapshot({ incomes: [salary(5)], accounts, reportedBalances: balancesOn('2026-12-01', '2026-12-28') });
    expect(getMonthSettlement(s, today)).toMatchObject({ needsAnswer: true, outdatedBalances: [{ id: 'cc' }] });
    const later = snapshot({ incomes: [salary(30)], accounts, reportedBalances: balancesOn('2026-12-01', '2026-12-28') });
    expect(getMonthSettlement(later, today)?.needsAnswer).toBe(false);
  });
});
