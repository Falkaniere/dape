import { describe, expect, it } from 'vitest';
import { ppm } from '../../src/types/brands';
import type { Snapshot } from '../../src/projection/snapshot';
import { balanceOutlook } from '../../src/projection/balance-outlook';
import type { OutlookStep } from '../../src/projection/balance-outlook';
import type { SpendingEstimates } from '../../src/statement/spending-pace';
import { R, c, checkingAccount, creditCard, d, installment, snapshotEmpty, tx } from './helpers';

const today = d('2027-01-13');
const NONE: SpendingEstimates = { cycles: 0, cardsWithoutPace: [], cardSpending: [], accountSpending: [] };
const base = (over: Partial<Snapshot> = {}): Snapshot => ({
  ...snapshotEmpty(),
  accounts: [checkingAccount()],
  cards: [creditCard()],
  reportedBalances: [{ accountId: 'cc', debtId: null, date: today, amount: R(1000) }],
  ...over,
});
const steps = (s: Snapshot, estimates = NONE, months = 3): OutlookStep[] => {
  const o = balanceOutlook(s, today, estimates, months);
  if (o.type !== 'complete') throw new Error('incomplete');
  return o.steps;
};
const salary = { id: 'i', type: 'fixed' as const, amount: R(5000), floor: null, day: 5, referenceMonth: null, start: d('2026-01-01'), end: null };
const bill = { id: 'b', description: 'Luz', amount: R(300), recurrence: 'monthly' as const, dueDay: 15, dueMonth: null, start: d('2026-01-01'), end: null };

describe('balanceOutlook', () => {
  it('runs the balance month after month, and the current month shows what already happened', () => {
    const r = steps(base({ incomes: [salary], bills: [bill] }));
    expect(r.map((x) => [x.referenceMonth, x.inflows, x.outflows, x.endBalance])).toEqual([
      ['2027-01', 5000, 300, 700], ['2027-02', 5000, 300, 5400], ['2027-03', 5000, 300, 10100],
    ]);
    expect(r[0]).toMatchObject({ settledInflows: 5000 });
  });
  it('splits the statement into spending, installments and third parties', () => {
    const s = base({
      transactions: [
        tx('a', { cardId: 'card', date: d('2027-01-10'), amount: R(700) }),
        tx('p', { cardId: 'card', amount: R(400), nInstallments: 2 }),
        tx('t', { cardId: 'card', date: d('2027-01-10'), amount: R(90), counterpart: 'Irmão' }),
      ],
      installments: [installment('p', 1, 2, 200, c('2027-02')), installment('p', 2, 2, 200, c('2027-03'))],
    });
    const [, feb, mar] = steps(s);
    expect(feb).toMatchObject({ outflows: 990, endBalance: 10, parts: { cardSpending: 700, installments: 200, thirdParties: 90 } });
    expect(mar?.parts).toMatchObject({ cardSpending: 0, installments: 200, thirdParties: 0 });
  });
  it('the estimate leaves in the month of the due date, apart from what is known', () => {
    const r = steps(base(), { ...NONE, cycles: 3, cardSpending: [{ cardId: 'card', referenceMonth: c('2027-02'), amount: R(600) }], accountSpending: [{ referenceMonth: c('2027-01'), amount: R(50) }] });
    expect(r.map((x) => [x.parts.cardEstimate, x.parts.accountEstimate, x.outflows, x.endBalance])).toEqual([[0, 50, 50, 950], [600, 0, 600, 350], [0, 0, 0, 350]]);
  });
  it('does not estimate a statement that was already paid', () => {
    const s = base({
      statements: [{ id: 'f', cardId: 'card', referenceMonth: c('2027-02'), closesAt: d('2027-01-11'), dueAt: d('2027-02-05'), reportedTotal: null }],
      transactions: [tx('pay', { type: 'statement_payment', accountId: 'cc', statementId: 'f', date: d('2027-01-12'), amount: R(100) })],
    });
    expect(steps(s, { ...NONE, cardSpending: [{ cardId: 'card', referenceMonth: c('2027-02'), amount: R(600) }] })[1]).toMatchObject({ outflows: 0 });
  });
  it('an advance on the open statement leaves the rest for the due date, and it takes the own spending first', () => {
    const s = base({
      statements: [{ id: 'f', cardId: 'card', referenceMonth: c('2027-02'), closesAt: d('2027-01-25'), dueAt: d('2027-02-05'), reportedTotal: null }],
      transactions: [
        tx('a', { cardId: 'card', date: d('2027-01-10'), amount: R(700) }), tx('t', { cardId: 'card', date: d('2027-01-10'), amount: R(300), counterpart: 'Irmão' }),
        tx('pay', { type: 'statement_payment', accountId: 'cc', statementId: 'f', date: d('2027-01-12'), amount: R(800) }),
      ],
    });
    const [jan, feb] = steps(s, { ...NONE, cardSpending: [{ cardId: 'card', referenceMonth: c('2027-02'), amount: R(60) }] });
    expect(jan).toMatchObject({ outflows: 800, parts: { settled: 800 } });
    expect(feb).toMatchObject({ outflows: 260, parts: { cardSpending: 0, thirdParties: 200, cardEstimate: 60 } });
  });
  it('a statement paid in two months never gives a negative part', () => {
    const s = base({
      statements: [{ id: 'f', cardId: 'card', referenceMonth: c('2027-02'), closesAt: d('2027-01-11'), dueAt: d('2027-02-05'), reportedTotal: null }],
      transactions: [
        tx('a', { cardId: 'card', date: d('2027-01-10'), amount: R(200) }), tx('t', { cardId: 'card', date: d('2027-01-10'), amount: R(800), counterpart: 'Irmão' }),
        tx('p1', { type: 'statement_payment', accountId: 'cc', statementId: 'f', date: d('2027-01-20'), amount: R(400) }),
        tx('p2', { type: 'statement_payment', accountId: 'cc', statementId: 'f', date: d('2027-02-02'), amount: R(600) }),
      ],
    });
    expect(steps(s).slice(0, 2).map((x) => [x.parts.cardSpending, x.parts.thirdParties])).toEqual([[200, 200], [0, 600]]);
  });
  it('promised money never enters, not even with a date', () => {
    expect(steps(base({ receivables: [{ id: 'r', transactionId: 'purchase', amount: R(9999), combinedDate: d('2027-02-10'), paidOffAt: null }] }))[1]).toMatchObject({ inflows: 0, endBalance: 1000 });
  });
  it('the surplus is not used on a debt; only the planned payment leaves', () => {
    const s = base({
      incomes: [salary],
      debts: [{ id: 'x', description: 'Empréstimo', rate: ppm(0), plannedPayment: R(500), dueDay: 10, priority: 1, paidOffAt: null }],
      reportedBalances: [{ accountId: 'cc', debtId: null, date: today, amount: R(1000) }, { accountId: null, debtId: 'x', date: today, amount: R(90000) }],
    });
    expect(steps(s)[1]).toMatchObject({ endBalance: 5000, parts: { debtPayments: 500 } });
  });
  it('the parts always add up to what leaves, and each balance follows from the previous one', () => {
    const s = base({ incomes: [salary], bills: [bill], transactions: [tx('a', { cardId: 'card', date: d('2027-01-10'), amount: R(700) }), tx('o', { accountId: 'cc', date: d('2027-02-02'), amount: R(33) })] });
    const r = steps(s, { ...NONE, cycles: 1, cardSpending: [{ cardId: 'card', referenceMonth: c('2027-03'), amount: R(41) }] });
    for (const [i, x] of r.entries()) {
      expect(Object.values(x.parts).reduce((t, v) => t + v, 0)).toBe(x.outflows);
      const previous = r[i - 1];
      if (previous) expect(x.endBalance).toBe(previous.endBalance + x.inflows - x.outflows);
    }
  });
  it('says what is missing instead of guessing', () => {
    expect(balanceOutlook(base({ reportedBalances: [] }), today, NONE)).toMatchObject({ type: 'incomplete', pendingItems: [{ type: 'account_without_balance' }] });
  });
});
