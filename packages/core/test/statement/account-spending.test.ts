import { describe, expect, it } from 'vitest';
import { accountSpendingLines } from '../../src/statement/account-spending';
import type { Snapshot } from '../../src/projection/snapshot';
import { R, c, checkingAccount, d, snapshotEmpty, tx } from '../projection/helpers';

const pix = (id: string, over: Parameters<typeof tx>[1] = {}) => tx(id, { accountId: 'cc', date: d('2027-01-10'), amount: R(100), ...over });
const lines = (...transactions: Snapshot['transactions']) => accountSpendingLines({ ...snapshotEmpty(), accounts: [checkingAccount()], transactions }, c('2027-01'));

describe('accountSpendingLines', () => {
  it('has what left an account in the month, with its category', () => {
    expect(lines(pix('a', { category: 'mercado' }), pix('before', { date: d('2026-12-31') }), pix('after', { date: d('2027-02-01') })))
      .toEqual([{ transactionId: 'a', amount: 100, kind: 'spending', category: 'mercado', counterpart: null }]);
  });
  it('leaves out bills, installment plans, card purchases, incomes and payments', () => {
    expect(lines(
      pix('bill', { billId: 'b' }), pix('plan', { nInstallments: 3 }), pix('card', { accountId: null, cardId: 'k' }), pix('income', { type: 'income' }), pix('debt', { type: 'debt_payment' }),
    )).toEqual([]);
  });
  it("someone else's purchase is not the user's spending", () => {
    expect(lines(pix('a', { counterpart: 'Irmão' }))).toMatchObject([{ kind: 'third_party', counterpart: 'Irmão' }]);
  });
  it('a refund lowers the category of the purchase, in the month it came back', () => {
    expect(lines(pix('a', { date: d('2026-12-20'), category: 'mercado' }), pix('r', { type: 'reversal', reversedId: 'a', amount: R(40) })))
      .toEqual([{ transactionId: 'r', amount: -40, kind: 'spending', category: 'mercado', counterpart: null }]);
    expect(lines(pix('r', { type: 'reversal', reversedId: 'gone' }))).toEqual([]);
  });
});
