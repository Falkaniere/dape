import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { getReserve, NO_RECOMMENDATION_TEXT } from '@/server/use-cases/get-reserve';

const today = civilDate('2027-01-05');
const base = (): Snapshot => ({
  accounts: [{ id: 'cc', name: 'Conta corrente', type: 'checking', inCash: true, inPosition: true }],
  reportedBalances: [{ accountId: 'cc', debtId: null, date: civilDate('2027-01-01'), amount: cents(191800) }],
  cards: [], statements: [], transactions: [], installments: [], receivables: [], debts: [], incomes: [],
  bills: [
    { id: 'a', description: 'Aluguel', amount: cents(140000), recurrence: 'monthly', dueDay: 5, dueMonth: null, start: civilDate('2026-01-01'), end: null },
    { id: 'l', description: 'Luz', amount: cents(31000), recurrence: 'monthly', dueDay: 18, dueMonth: null, start: civilDate('2026-01-01'), end: null },
    { id: 'ipva', description: 'IPVA', amount: cents(60000), recurrence: 'yearly', dueDay: 20, dueMonth: 3, start: civilDate('2026-01-01'), end: null },
  ],
});
const withReserve = (amount: number): Snapshot => {
  const s = base();
  s.accounts.push({ id: 'res', name: 'Reserva', type: 'reserve', inCash: false, inPosition: true });
  s.reportedBalances.push({ accountId: 'res', debtId: null, date: civilDate('2027-01-02'), amount: cents(amount) });
  return s;
};

describe('getReserve', () => {
  it('reporting 100000 of reserve raises the position by 100000 and does not change cash', () => {
    const without = getReserve(base(), today);
    const withValue = getReserve(withReserve(100000), today);
    expect(withValue.currentPosition! - without.currentPosition!).toBe(100000);
    expect(withValue.currentCash).toBe(without.currentCash);
    expect(withValue.reserveEffect).toEqual({ inPosition: 100000, inCash: 0 });
  });
  it('lists "where the money is" with each account\'s balance computed by the core', () => {
    const r = getReserve(withReserve(100000), today);
    expect(r.accounts).toEqual([
      { id: 'cc', name: 'Conta corrente', type: 'checking', balance: 191800, inCash: true },
      { id: 'res', name: 'Reserva', type: 'reserve', balance: 100000, inCash: false },
    ]);
    expect(r.reserveTotal).toBe(100000);
    expect(r.knownReserve).toBe(100000);
  });
  it('an account without a reported balance appears with a null balance (the app asks)', () => {
    const s = withReserve(1);
    s.reportedBalances = s.reportedBalances.filter((x) => x.accountId !== 'res');
    expect(getReserve(s, today).accounts.find((c) => c.id === 'res')?.balance).toBeNull();
    expect(getReserve(s, today).knownReserve).toBeNull();
    expect(getReserve(base(), today).knownReserve).toBe(0);
  });
  it('targets of 1, 2 and 3 months of bills (monthly bills only) and how many months the reserve covers', () => {
    const r = getReserve(withReserve(400000), today);
    expect(r.goals).toEqual([
      { months: 1, amount: 171000, reached: true },
      { months: 2, amount: 342000, reached: true },
      { months: 3, amount: 513000, reached: false },
    ]);
    expect(r.coveredMonths).toBe(2);
  });
  it('without monthly bills there are no targets', () => {
    const s = base();
    s.bills = [];
    expect(getReserve(s, today).goals).toEqual([]);
  });
  it('the no-recommendation text is fixed', () => {
    expect(NO_RECOMMENDATION_TEXT).toBe('O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.');
  });
  it('without complete data the position is null (never a guess)', () => {
    const s = base();
    s.reportedBalances = [];
    expect(getReserve(s, today).currentPosition).toBeNull();
  });
});
