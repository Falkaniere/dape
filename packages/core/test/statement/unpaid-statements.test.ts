import { describe, expect, it } from 'vitest';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { balanceOutlook } from '../../src/projection/balance-outlook';
import { project } from '../../src/projection/project';
import type { Snapshot } from '../../src/projection/snapshot';
import { dueDateBalance } from '../../src/statement/due-date-balance';
import type { SpendingEstimates } from '../../src/statement/spending-pace';
import { leavingStatements, overdueStatements, unpaidStatements } from '../../src/statement/unpaid-statements';
import { R, c, checkingAccount, creditCard, d, snapshotEmpty, tx } from '../projection/helpers';

const TODAY = d('2027-01-13');
const NO_ESTIMATES: SpendingEstimates = { cycles: 0, cardsWithoutPace: [], cardSpending: [], accountSpending: [] };

/** The statement of January closed on 25/12 and was due on 05/01; the balance is of 10/01. Nobody said it was paid. */
function dueBeforeTheBalance(over: Partial<Snapshot> = {}): Snapshot {
  return {
    ...snapshotEmpty(),
    accounts: [checkingAccount()],
    reportedBalances: [{ accountId: 'cc', debtId: null, date: d('2027-01-10'), amount: R(500000) }],
    cards: [creditCard()],
    statements: [{ id: 'january', cardId: 'card', referenceMonth: c('2027-01'), closesAt: d('2026-12-25'), dueAt: d('2027-01-05'), reportedTotal: null }],
    transactions: [tx('market', { cardId: 'card', date: d('2026-12-10'), amount: R(120000) })],
    ...over,
  };
}
const payment = (date: string, amount: number) => tx('payment', { type: 'statement_payment', accountId: 'cc', statementId: 'january', date: d(date), amount: R(amount) });
const withPayment = (date: string, amount: number) => {
  const s = dueBeforeTheBalance();
  return { ...s, transactions: [...s.transactions, payment(date, amount)] };
};
const firstStep = (s: Snapshot) => {
  const p = project(s, TODAY, { dailySpending: R(0), surplusStrategy: 'keep', horizonMonths: 2 });
  if (p.type !== 'complete') throw new Error('incomplete');
  return p.steps[0];
};

describe('unpaidStatements', () => {
  it('lists what is owed in each statement without a payment', () => {
    expect(unpaidStatements(dueBeforeTheBalance(), nationalBankHolidays)).toEqual([
      { cardId: 'card', referenceMonth: '2027-01', statementId: 'january', closesAt: '2026-12-25', dueAt: '2027-01-05', accountId: 'cc', owed: 120000 },
    ]);
  });
  it('a recorded payment settles it; one made while it was open only lowers what is owed', () => {
    expect(unpaidStatements(withPayment('2027-01-05', 120000), nationalBankHolidays)).toEqual([]);
    expect(unpaidStatements(withPayment('2026-12-20', 20000), nationalBankHolidays)).toMatchObject([{ owed: 100000 }]);
    expect(unpaidStatements(withPayment('2026-12-20', 120000), nationalBankHolidays)).toEqual([]);
  });
  it('leaves out a card paid with money outside the balance, and a statement that is a credit', () => {
    expect(unpaidStatements(dueBeforeTheBalance({ accounts: [checkingAccount('cc', { inCash: false })] }), nationalBankHolidays)).toEqual([]);
    expect(unpaidStatements(dueBeforeTheBalance({ transactions: [tx('market', { cardId: 'card', date: d('2026-12-10'), amount: R(0) })] }), nationalBankHolidays)).toEqual([]);
  });
});

describe('overdueStatements', () => {
  it('is due this month, up to the reported balance, and nobody said it was paid', () => {
    expect(overdueStatements(dueBeforeTheBalance(), TODAY, nationalBankHolidays).map((f) => f.statementId)).toEqual(['january']);
    expect(overdueStatements(withPayment('2027-01-05', 120000), TODAY, nationalBankHolidays)).toEqual([]);
  });
  it('is not the one of a past month, the one due after the balance, or one that cannot be marked as paid', () => {
    expect(overdueStatements(dueBeforeTheBalance(), d('2027-02-13'), nationalBankHolidays)).toEqual([]);
    const reported = [{ accountId: 'cc', debtId: null, date: d('2027-01-04'), amount: R(500000) }];
    expect(overdueStatements(dueBeforeTheBalance({ reportedBalances: reported }), TODAY, nationalBankHolidays)).toEqual([]);
    expect(overdueStatements(dueBeforeTheBalance({ statements: [] }), TODAY, nationalBankHolidays)).toEqual([]);
  });
});

describe('leavingStatements', () => {
  it('are the ones that still leave the cash: overdue in the month or due after the balance', () => {
    expect(leavingStatements(dueBeforeTheBalance(), TODAY, nationalBankHolidays)).toHaveLength(1);
    expect(leavingStatements(dueBeforeTheBalance({ statements: [] }), TODAY, nationalBankHolidays)).toEqual([]);
    expect(leavingStatements(dueBeforeTheBalance(), d('2027-02-13'), nationalBankHolidays)).toEqual([]);
  });
});

describe('an overdue statement without a payment', () => {
  it('still leaves the cash of the month, instead of counting as paid', () => {
    expect(firstStep(dueBeforeTheBalance())).toMatchObject({ paidStatements: 120000, settledOutflows: 0, monthEndCash: 380000 });
    expect(firstStep(withPayment('2027-01-05', 120000))).toMatchObject({ paidStatements: 0, settledOutflows: 120000, monthEndCash: 500000 });
  });
  it('enters the outflows of the running balance, with its own parts', () => {
    const outlook = balanceOutlook(dueBeforeTheBalance(), TODAY, NO_ESTIMATES, 2);
    if (outlook.type !== 'complete') throw new Error('incomplete');
    expect(outlook.steps[0]).toMatchObject({ outflows: 120000, endBalance: 380000, parts: { cardSpending: 120000, settled: 0 } });
    expect(outlook.steps[1]).toMatchObject({ outflows: 0, endBalance: 380000 });
  });
  it('splits the installments and the third parties of the overdue statement', () => {
    const s = dueBeforeTheBalance({ transactions: [
      tx('market', { cardId: 'card', date: d('2026-12-10'), amount: R(70000) }), tx('friend', { cardId: 'card', date: d('2026-12-11'), amount: R(50000), counterpart: 'Bia' }),
    ] });
    const outlook = balanceOutlook(s, TODAY, NO_ESTIMATES, 1);
    expect(outlook.type === 'complete' && outlook.steps[0]?.parts).toMatchObject({ cardSpending: 70000, thirdParties: 50000 });
  });
  it('is also missing on a later due date of the same month', () => {
    const due = { dueAt: d('2027-01-20'), monthStart: R(500000), debtPayments: R(0) };
    expect(dueDateBalance(dueBeforeTheBalance(), TODAY, due)).toBe(380000);
    expect(dueDateBalance(dueBeforeTheBalance(), TODAY, { ...due, dueAt: d('2027-02-05') })).toBe(500000);
  });
});
