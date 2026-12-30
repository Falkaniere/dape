import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@dape/core';
import { getMoney } from '@/server/use-cases/get-money';
import { checkingAccount, d, tx } from '../../../../../packages/core/test/projection/helpers';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

describe('getMoney', () => {
  it('gives the numbers of the approved screen', () => {
    expect(getMoney(nowSnapshot, TODAY)).toEqual({
      balance: reais(1245),
      monthEnd: { referenceMonth: '2027-01', balance: reais(815), after: ['Luz', 'Internet'], estimate: 0 },
      accounts: [{ id: 'cc', name: 'Conta Itaú', balance: reais(1245), updatedAt: TODAY, inCash: true }],
      reserve: { accounts: [{ id: 'reserve', name: 'Reserva', balance: reais(3000), updatedAt: TODAY, inCash: false }], saved: reais(3000), goal: reais(5100) },
    });
  });

  it('names what is left to pay only when that alone explains how the month ends', () => {
    const withIncome: Snapshot = { ...nowSnapshot, incomes: [...nowSnapshot.incomes, { ...nowSnapshot.incomes[0]!, id: 'extra', amount: reais(100), day: 20 }] };
    expect(getMoney(withIncome, TODAY).monthEnd).toMatchObject({ balance: reais(915), after: null });
  });

  it('a statement is named as such', () => {
    const s: Snapshot = { ...nowSnapshot, bills: nowSnapshot.bills.slice(0, 3), transactions: nowSnapshot.transactions.filter((t) => t.id !== 'paid-cycle-jan') };
    expect(getMoney(s, TODAY).monthEnd?.after).toEqual(['Fatura Cartão principal']);
  });

  it('a late statement says its month', () => {
    const s: Snapshot = {
      ...nowSnapshot, bills: nowSnapshot.bills.slice(0, 3), transactions: nowSnapshot.transactions.filter((t) => t.id !== 'paid-cycle-dec'),
      reportedBalances: [{ accountId: 'cc', debtId: null, date: d('2026-12-01'), amount: reais(1) }, ...nowSnapshot.reportedBalances],
    };
    expect(getMoney(s, TODAY).monthEnd?.after).toEqual(['Fatura Cartão principal de dezembro']);
  });

  it('nothing left to pay: the month ends with what there is', () => {
    const s: Snapshot = { ...nowSnapshot, bills: nowSnapshot.bills.slice(0, 3) };
    expect(getMoney(s, TODAY).monthEnd).toMatchObject({ balance: reais(1245), after: [] });
  });

  it('says how much of the month end is an estimate of spending', () => {
    const pix = ['2026-10-10', '2026-11-10', '2026-12-10'].map((date) => tx(date, { accountId: 'cc', date: d(date), amount: reais(300) }));
    const { monthEnd } = getMoney({ ...nowSnapshot, transactions: [...nowSnapshot.transactions, ...pix] }, TODAY);
    expect(monthEnd!.estimate).toBeGreaterThan(0);
    expect(monthEnd!.after).toBeNull();
  });

  it('the estimate has the card too, when its statement closes and is due in the same month', () => {
    const statements = nowSnapshot.statements.map((x) => ({ ...x, closesAt: d(`${x.referenceMonth}-20`), dueAt: d(`${x.referenceMonth}-28`) }));
    const { monthEnd } = getMoney({ ...nowSnapshot, statements, cards: [{ ...nowSnapshot.cards[0]!, closingDay: 20, dueDay: 28 }] }, TODAY);
    expect(monthEnd!.estimate).toBeGreaterThan(0);
  });

  it('without a balance there is no total and no month end', () => {
    expect(getMoney({ ...nowSnapshot, reportedBalances: [] }, TODAY)).toMatchObject({ balance: null, monthEnd: null, reserve: { saved: null } });
  });

  it('keeps apart, among the accounts, the one outside the daily balance', () => {
    const s: Snapshot = { ...nowSnapshot, accounts: [...nowSnapshot.accounts, checkingAccount('sav', { name: 'Poupança', type: 'savings', inCash: false })] };
    expect(getMoney(s, TODAY)).toMatchObject({ balance: reais(1245), accounts: [{ id: 'cc' }, { id: 'sav', balance: null, updatedAt: null, inCash: false }] });
  });
});
