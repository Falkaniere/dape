import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../../src/projection/snapshot';
import { installmentPlans } from '../../src/occurrences/installment-plans';
import { R, c, checkingAccount, creditCard, d, installment, snapshotEmpty, tx } from '../projection/helpers';

const today = d('2027-01-13');
const base = (over: Partial<Snapshot>): Snapshot => ({ ...snapshotEmpty(), accounts: [checkingAccount()], cards: [creditCard()], ...over });
const three = (id: string, amount = 100) => ['2027-01', '2027-02', '2027-03'].map((m, i) => installment(id, i + 1, 3, amount, c(m)));

describe('installmentPlans', () => {
  it('says the next installment, how much is left and when it ends', () => {
    const r = installmentPlans(base({ transactions: [tx('p', { cardId: 'card', nInstallments: 3, description: 'Geladeira' })], installments: three('p') }), today);
    expect(r.plans).toEqual([{ transactionId: 'p', description: 'Geladeira', cardId: 'card', nextNumber: 2, count: 3, amount: 100, remaining: 2, remainingAmount: 200, endsAt: '2027-03' }]);
    expect(r).toMatchObject({ remainingAmount: 200, byMonth: [{ referenceMonth: '2027-02', amount: 100 }, { referenceMonth: '2027-03', amount: 100 }], drops: [{ referenceMonth: '2027-04', amount: 100 }] });
  });
  it('an installment on a statement already paid is settled', () => {
    const r = installmentPlans(base({
      statements: [{ id: 'f', cardId: 'card', referenceMonth: c('2027-02'), closesAt: d('2027-01-12'), dueAt: d('2027-02-05'), reportedTotal: null }],
      transactions: [tx('p', { cardId: 'card', nInstallments: 3 }), tx('pay', { type: 'statement_payment', statementId: 'f', accountId: 'cc', date: d('2027-01-13') })], installments: three('p'),
    }), today);
    expect(r.plans[0]).toMatchObject({ nextNumber: 3, remaining: 1 });
  });
  it('a booklet on the account follows its own due dates', () => {
    const r = installmentPlans(base({
      transactions: [tx('p', { accountId: 'cc', nInstallments: 2 })],
      installments: [{ ...installment('p', 1, 2, 50, c('2027-01')), dueAt: d('2027-01-13') }, { ...installment('p', 2, 2, 50, c('2027-02')), dueAt: d('2027-02-13') }],
    }), today);
    expect(r.plans[0]).toMatchObject({ cardId: null, nextNumber: 2, remainingAmount: 50, endsAt: '2027-02' });
  });
  it("leaves out other people's purchases, reversed ones and finished ones", () => {
    const r = installmentPlans(base({
      transactions: [
        tx('t', { cardId: 'card', nInstallments: 3, counterpart: 'Irmão' }), tx('r', { cardId: 'card', nInstallments: 3, amount: R(300) }), tx('u', { type: 'reversal', reversedId: 'r', amount: R(300) }),
        tx('old', { cardId: 'card', nInstallments: 2 }),
      ],
      installments: [...three('t'), ...three('r'), installment('old', 2, 2, 10, c('2026-12'))],
    }), today);
    expect(r).toEqual({ plans: [], byMonth: [], drops: [], remainingAmount: 0 });
  });
  it('a month is only a relief when less leaves than the month before', () => {
    const r = installmentPlans(base({
      transactions: [tx('a', { cardId: 'card', nInstallments: 3 }), tx('b', { cardId: 'card', nInstallments: 2 })],
      installments: [...three('a'), installment('b', 1, 2, 40, c('2027-03')), installment('b', 2, 2, 40, c('2027-04'))],
    }), today);
    expect(r.byMonth.map((m) => m.amount)).toEqual([100, 140, 40]);
    expect(r.drops).toEqual([{ referenceMonth: '2027-04', amount: 100 }, { referenceMonth: '2027-05', amount: 40 }]);
  });
});
