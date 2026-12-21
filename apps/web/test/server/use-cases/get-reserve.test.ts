import { describe, expect, it } from 'vitest';
import { cents, dateCivil } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { getReserve, NOT_RECOMMENDATION_TEXT } from '@/server/use-cases/get-reserve';

const today = dateCivil('2027-01-05');
const base = (): Snapshot => ({
  accounts: [{ id: 'cc', name: 'Conta corrente', type: 'checking', entersInCash: true, entersInPosition: true }],
  balancesProvided: [{ accountId: 'cc', debtId: null, date: dateCivil('2027-01-01'), value: cents(191800) }],
  cards: [], invoices: [], entries: [], installments: [], receivable: [], debts: [], incomes: [],
  commitments: [
    { id: 'a', description: 'Aluguel', value: cents(140000), recurrence: 'monthly', dayDueDate: 5, monthDueDate: null, start: dateCivil('2026-01-01'), end: null },
    { id: 'l', description: 'Luz', value: cents(31000), recurrence: 'monthly', dayDueDate: 18, monthDueDate: null, start: dateCivil('2026-01-01'), end: null },
    { id: 'ipva', description: 'IPVA', value: cents(60000), recurrence: 'yearly', dayDueDate: 20, monthDueDate: 3, start: dateCivil('2026-01-01'), end: null },
  ],
});
const withReserve = (value: number): Snapshot => {
  const s = base();
  s.accounts.push({ id: 'res', name: 'Reserva', type: 'reserve', entersInCash: false, entersInPosition: true });
  s.balancesProvided.push({ accountId: 'res', debtId: null, date: dateCivil('2027-01-02'), value: cents(value) });
  return s;
};

describe('getReserve', () => {
  it('entering 100000 of reserve raises the position by 100000 and does not change cash', () => {
    const sem = getReserve(base(), today);
    const com = getReserve(withReserve(100000), today);
    expect(com.positionCurrent! - sem.positionCurrent!).toBe(100000);
    expect(com.cashCurrent).toBe(sem.cashCurrent);
    expect(com.reserveEffect).toEqual({ inPosition: 100000, inCash: 0 });
  });
  it('lists "where the money is" with each account\'s balance computed by the core', () => {
    const r = getReserve(withReserve(100000), today);
    expect(r.accounts).toEqual([
      { id: 'cc', name: 'Conta corrente', type: 'checking', balance: 191800, entersInCash: true },
      { id: 'res', name: 'Reserva', type: 'reserve', balance: 100000, entersInCash: false },
    ]);
    expect(r.reserveTotal).toBe(100000);
  });
  it('an account without a provided balance appears with a null balance (the app asks)', () => {
    const s = withReserve(1);
    s.balancesProvided = s.balancesProvided.filter((x) => x.accountId !== 'res');
    expect(getReserve(s, today).accounts.find((c) => c.id === 'res')?.balance).toBeNull();
  });
  it('goals of 1, 2 and 3 months of bills (monthly commitments only) and how many months the reserve covers', () => {
    const r = getReserve(withReserve(400000), today);
    expect(r.goals).toEqual([
      { months: 1, value: 171000, reached: true },
      { months: 2, value: 342000, reached: true },
      { months: 3, value: 513000, reached: false },
    ]);
    expect(r.monthsCovered).toBe(2);
  });
  it('without monthly commitments there are no goals', () => {
    const s = base();
    s.commitments = [];
    expect(getReserve(s, today).goals).toEqual([]);
  });
  it('the non-recommendation text is fixed', () => {
    expect(NOT_RECOMMENDATION_TEXT).toBe('O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.');
  });
  it('without complete data the position is null (never a guess)', () => {
    const s = base();
    s.balancesProvided = [];
    expect(getReserve(s, today).positionCurrent).toBeNull();
  });
});
