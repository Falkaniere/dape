import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { balanceNote } from '@/server/use-cases/proposals/balance-note';

const today = civilDate('2027-01-13');
const balance = (date: string) => ({ accountId: 'a', debtId: null, date: civilDate(date), amount: cents(100000) });
const s = (over: Partial<Snapshot> = {}): Snapshot => ({
  accounts: [{ id: 'a', name: 'Itaú', type: 'checking', inCash: true, inPosition: true }], reportedBalances: [balance('2027-01-13')],
  cards: [], statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [], ...over,
});
const data = { type: 'expense' as const, date: '2027-01-13', paymentMethodId: 'a', paymentMethodType: 'account' as const, installments: 1 };

describe('balanceNote', () => {
  it('up to the day of the reported balance, the money is taken as already gone or already in', () => {
    expect(balanceNote(data, s(), today)).toBe('O saldo de Itaú foi informado em 13/01/2027 e fica como está: o app entende que esse gasto já tinha saído. Se ainda não tinha, informe o saldo de novo em Seu dinheiro.');
    expect(balanceNote({ ...data, type: 'income', date: '2027-01-02' }, s(), today)).toBe('O saldo de Itaú foi informado em 13/01/2027 e fica como está: o app entende que essa entrada já tinha caído. Se ainda não tinha, informe o saldo de novo em Seu dinheiro.');
  });
  it('after it the balance moves, so there is nothing to say', () => {
    expect(balanceNote({ ...data, date: '2027-01-14' }, s(), civilDate('2027-01-14'))).toBeNull();
  });
  it('nothing to say without a balance, on a card, in installments, for another type or without a date', () => {
    expect(balanceNote(data, s({ reportedBalances: [] }), today)).toBeNull();
    for (const over of [{ paymentMethodType: 'card' as const }, { installments: 3 }, { type: 'transfer' as const }, { date: null }, { paymentMethodId: null }]) expect(balanceNote({ ...data, ...over }, s(), today)).toBeNull();
  });
});
