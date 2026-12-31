import { describe, expect, it } from 'vitest';
import { referenceMonth } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { getReserve, monthlyBills } from '@/server/use-cases/get-reserve';
import { checkingAccount, d } from '../../../../../packages/core/test/projection/helpers';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const bill = nowSnapshot.bills[0]!;

describe('getReserve', () => {
  it('compares what is saved with one month of bills', () => {
    const { saved, goal, accounts } = getReserve(nowSnapshot, TODAY);
    expect({ saved, goal }).toEqual({ saved: reais(3000), goal: reais(5100) });
    expect(accounts).toEqual([{ id: 'reserve', name: 'Reserva', balance: reais(3000), updatedAt: TODAY, inCash: false }]);
  });

  it('is unknown, never zero, without a reserve account or while one of them has no balance', () => {
    expect(getReserve({ ...nowSnapshot, accounts: [checkingAccount()] }, TODAY)).toMatchObject({ saved: null, accounts: [] });
    const second: Snapshot = { ...nowSnapshot, accounts: [...nowSnapshot.accounts, checkingAccount('r2', { type: 'reserve', inCash: false })] };
    expect(getReserve(second, TODAY).saved).toBeNull();
  });

  it('has no goal without monthly bills', () => {
    expect(getReserve({ ...nowSnapshot, bills: [{ ...bill, recurrence: 'yearly' }] }, TODAY).goal).toBeNull();
  });
});

describe('monthlyBills', () => {
  it('leaves out the ones that ended and the ones that are not monthly', () => {
    const bills = [bill, { ...bill, id: 'old', end: d('2027-01-12') }, { ...bill, id: 'last', end: TODAY }, { ...bill, id: 'once', recurrence: 'once' as const }];
    expect(monthlyBills({ ...nowSnapshot, bills }, TODAY)).toBe(reais(5200));
  });
  it('counts what each one costs this month, not what it will', () => {
    const changed = (from: string) => ({ ...nowSnapshot, bills: [{ ...bill, changes: [{ from: referenceMonth(from), amount: reais(1), dueDay: 5 }] }] });
    expect(monthlyBills(changed('2027-01'), TODAY)).toBe(reais(1));
    expect(monthlyBills(changed('2027-02'), TODAY)).toBe(bill.amount);
  });
});
