import { describe, expect, it } from 'vitest';
import { monthTotals } from '../../src/projection/month-totals';
import type { MonthTotals } from '../../src/projection/month-totals';
import { project } from '../../src/projection/project';
import type { Snapshot } from '../../src/projection/snapshot';
import { c, checkingAccount, d, installment, R, snapshotEmpty, tx } from './helpers';

const TODAY = d('2027-01-05');

function base(): Snapshot {
  const s = snapshotEmpty();
  s.accounts.push(checkingAccount('cc'));
  s.cards.push({ id: 'card', name: 'Cartão', closingDay: 3, dueDay: 10, paymentAccountId: 'cc' });
  s.reportedBalances.push({ accountId: 'cc', debtId: null, date: d('2027-01-04'), amount: R(50000) });
  s.incomes.push({ id: 'salary', type: 'fixed', amount: R(520000), floor: null, day: 30, referenceMonth: null, start: TODAY, end: null });
  s.bills.push({ id: 'rent', description: 'Aluguel', amount: R(281000), recurrence: 'monthly', dueDay: 15, dueMonth: null, start: TODAY, end: null });
  return s;
}

function totals(s: Snapshot, dailySpending = 0): MonthTotals[] {
  const p = project(s, TODAY, { dailySpending: R(dailySpending), surplusStrategy: 'avalanche', horizonMonths: 4 });
  if (p.type !== 'complete') throw new Error('incomplete');
  return p.steps.map(monthTotals);
}
const outflows = (s: Snapshot) => totals(s).map((t) => t.outflows - 281000);

describe('monthTotals', () => {
  it('outflows are the bills plus the daily spending, and the leftover closes the sum', () => {
    expect(totals(base(), 5000)[1]).toEqual({ inflows: 520000, outflows: 281000 + 28 * 5000, leftover: 99000 });
  });

  it('includes what the reported balance already had of the month', () => {
    const s = base();
    s.transactions.push(tx('p', { amount: R(281000), accountId: 'cc', billId: 'rent', referenceMonth: c('2027-01'), date: d('2027-01-03') }));
    expect(totals(s)[0]).toEqual({ inflows: 520000, outflows: 281000, leftover: 239000 });
  });

  it('is negative in a month that does not close', () => {
    const s = base();
    s.bills.push({ id: 'ipva', description: 'IPVA', amount: R(300000), recurrence: 'once', dueDay: 10, dueMonth: 2, start: d('2027-02-01'), end: null } as never);
    expect(totals(s)[1]?.leftover).toBe(-61000);
  });

  it('planned debt payments stay out: they come from the leftover', () => {
    const s = base();
    s.debts.push({ id: 'loan', description: 'Empréstimo', rate: 30000, plannedPayment: R(50000), dueDay: 15, priority: 1, paidOffAt: null } as never);
    s.reportedBalances.push({ accountId: null, debtId: 'loan', date: TODAY, amount: R(400000) });
    expect(totals(s)[1]).toEqual({ inflows: 520000, outflows: 281000, leftover: 239000 });
  });

  it('a new expense on the account weighs on its own month', () => {
    const s = base();
    s.transactions.push(tx('market', { amount: R(8490), accountId: 'cc', date: TODAY }));
    expect(outflows(s)).toEqual([8490, 0, 0, 0]);
  });

  it('a card purchase weighs on the month its statement is due', () => {
    const s = base();
    s.transactions.push(tx('shoes', { amount: R(20000), cardId: 'card', date: TODAY }));
    expect(outflows(s)).toEqual([0, 20000, 0, 0]);
  });

  it('each installment weighs on its own month', () => {
    const s = base();
    s.transactions.push(tx('tv', { amount: R(10000), totalAmount: R(30000), nInstallments: 3, cardId: 'card', date: TODAY }));
    for (const [i, m] of ['2027-01', '2027-02', '2027-03'].entries()) s.installments.push(installment('tv', i + 1, 3, 10000, c(m)));
    expect(outflows(s)).toEqual([10000, 10000, 10000, 0]);
  });
});
