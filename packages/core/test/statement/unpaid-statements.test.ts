import { describe, expect, it } from 'vitest';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { balanceOutlook } from '../../src/projection/balance-outlook';
import { project } from '../../src/projection/project';
import type { Snapshot } from '../../src/projection/snapshot';
import { dueDateBalance } from '../../src/statement/due-date-balance';
import type { SpendingEstimates } from '../../src/statement/spending-pace';
import { leavingMonth, leavingStatements, overdueStatements, unpaidStatements } from '../../src/statement/unpaid-statements';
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
const february = { accountId: 'cc', debtId: null, date: d('2027-02-10'), amount: R(300000) };
const firstStep = (s: Snapshot, today = TODAY) => {
  const p = project(s, today, { dailySpending: R(0), surplusStrategy: 'keep', horizonMonths: 2 });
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
  it('stays overdue after the month turns, even with a newer balance', () => {
    expect(overdueStatements(dueBeforeTheBalance(), d('2027-02-13'), nationalBankHolidays)).toHaveLength(1);
    expect(overdueStatements(dueBeforeTheBalance({ reportedBalances: [...dueBeforeTheBalance().reportedBalances, february] }), d('2027-02-13'), nationalBankHolidays)).toHaveLength(1);
  });
  it('is not one from before the first reported balance, whose payment nobody could have told', () => {
    expect(overdueStatements(dueBeforeTheBalance({ reportedBalances: [february] }), d('2027-02-13'), nationalBankHolidays)).toEqual([]);
  });
  it('is not the one due after the balance, or one that cannot be marked as paid', () => {
    const reported = [{ accountId: 'cc', debtId: null, date: d('2027-01-04'), amount: R(500000) }];
    expect(overdueStatements(dueBeforeTheBalance({ reportedBalances: reported }), TODAY, nationalBankHolidays)).toEqual([]);
    expect(overdueStatements(dueBeforeTheBalance({ statements: [] }), TODAY, nationalBankHolidays)).toEqual([]);
  });
});

describe('leavingStatements', () => {
  it('are the ones that still leave the cash: overdue in the month or due after the balance', () => {
    expect(leavingStatements(dueBeforeTheBalance(), TODAY, nationalBankHolidays)).toHaveLength(1);
    expect(leavingStatements(dueBeforeTheBalance({ statements: [] }), TODAY, nationalBankHolidays)).toEqual([]);
    expect(leavingStatements(dueBeforeTheBalance(), d('2027-02-13'), nationalBankHolidays)).toHaveLength(1);
    expect(leavingStatements(dueBeforeTheBalance({ reportedBalances: [february] }), d('2027-02-13'), nationalBankHolidays)).toEqual([]);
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

describe('leavingMonth', () => {
  it('is the month it is due or, when that is over, the current one', () => {
    expect(leavingMonth(d('2027-02-05'), TODAY)).toBe('2027-02');
    expect(leavingMonth(d('2027-01-05'), TODAY)).toBe('2027-01');
    expect(leavingMonth(d('2026-12-07'), TODAY)).toBe('2027-01');
  });
});

describe('a statement of a month that is over, never confirmed as paid', () => {
  const FEBRUARY = d('2027-02-13');
  const reported = [...dueBeforeTheBalance().reportedBalances, february];
  it('leaves the cash of the current month, once', () => {
    expect(firstStep(dueBeforeTheBalance({ reportedBalances: reported }), FEBRUARY)).toMatchObject({ paidStatements: 120000, settledOutflows: 0, monthEndCash: 180000 });
    const outlook = balanceOutlook(dueBeforeTheBalance({ reportedBalances: reported }), FEBRUARY, NO_ESTIMATES, 2);
    if (outlook.type !== 'complete') throw new Error('incomplete');
    expect(outlook.steps[0]).toMatchObject({ outflows: 120000, endBalance: 180000, parts: { cardSpending: 120000, settled: 0 } });
    expect(outlook.steps[1]).toMatchObject({ outflows: 0, endBalance: 180000 });
  });
  it('is also an outflow of the current month when it was due after the last balance', () => {
    const old = [{ accountId: 'cc', debtId: null, date: d('2027-01-04'), amount: R(500000) }];
    expect(firstStep(dueBeforeTheBalance({ reportedBalances: old }), FEBRUARY)).toMatchObject({ paidStatements: 120000, settledOutflows: 0, monthEndCash: 380000 });
  });
  it('splits the installments and the third parties in the current month', () => {
    const s = dueBeforeTheBalance({ reportedBalances: reported, transactions: [
      tx('market', { cardId: 'card', date: d('2026-12-10'), amount: R(70000) }), tx('friend', { cardId: 'card', date: d('2026-12-11'), amount: R(50000), counterpart: 'Bia' }),
    ] });
    const outlook = balanceOutlook(s, FEBRUARY, NO_ESTIMATES, 1);
    expect(outlook.type === 'complete' && outlook.steps[0]?.parts).toMatchObject({ cardSpending: 70000, thirdParties: 50000 });
  });
  it('is missing on a due date of the current month, and only there', () => {
    const due = { dueAt: d('2027-02-20'), monthStart: R(300000), debtPayments: R(0) };
    const s = dueBeforeTheBalance({ reportedBalances: reported });
    expect(dueDateBalance(s, FEBRUARY, due)).toBe(180000);
    expect(dueDateBalance(s, FEBRUARY, { ...due, dueAt: d('2027-03-05') })).toBe(300000);
  });
});

describe('a partial payment', () => {
  const partly = (reportedTotal: number | null = null, balance: Snapshot['reportedBalances'] = dueBeforeTheBalance().reportedBalances): Snapshot => {
    const s = withPayment('2027-01-05', 50000);
    return { ...s, reportedBalances: balance, statements: s.statements.map((f) => ({ ...f, reportedTotal: reportedTotal === null ? null : R(reportedTotal) })) };
  };
  it('leaves the rest owed, and the rest leaves the cash', () => {
    expect(unpaidStatements(partly(), nationalBankHolidays)).toMatchObject([{ owed: 70000 }]);
    expect(firstStep(partly())).toMatchObject({ paidStatements: 70000, settledOutflows: 50000, monthEndCash: 430000 });
  });
  it('the rest due after the balance leaves once', () => {
    const before = [{ accountId: 'cc', debtId: null, date: d('2027-01-04'), amount: R(500000) }];
    expect(firstStep(partly(null, before))).toMatchObject({ paidStatements: 120000, monthEndCash: 380000 });
    const outlook = balanceOutlook(partly(null, before), TODAY, NO_ESTIMATES, 1);
    expect(outlook.type === 'complete' && outlook.steps[0]?.parts).toMatchObject({ cardSpending: 120000 });
  });
  it('settles the statement when it covers what the bank charged', () => {
    expect(unpaidStatements(partly(50000), nationalBankHolidays)).toEqual([]);
    expect(unpaidStatements(partly(80000), nationalBankHolidays)).toMatchObject([{ owed: 30000 }]);
  });
});
