import { describe, expect, it } from 'vitest';
import { project } from '../../src/projection/project';
import type { Step } from '../../src/projection/project';
import type { Snapshot } from '../../src/projection/snapshot';
import { c, checkingAccount, d, tx, R, snapshotEmpty } from './helpers';

const TODAY = d('2026-12-27');
const params = { dailySpending: R(0), surplusStrategy: 'avalanche' as const, horizonMonths: 3 };

/** Everything registered on 27/12 with the balance of that day: a bill already due, and a salary that lands on the 30th. */
function registeredLateInTheMonth(): Snapshot {
  const s = snapshotEmpty();
  s.accounts.push(checkingAccount('cc'));
  s.reportedBalances.push({ accountId: 'cc', debtId: null, date: TODAY, amount: R(300000) });
  s.bills.push({ id: 'rent', description: 'Aluguel', amount: R(400000), recurrence: 'monthly', dueDay: 10, dueMonth: null, start: TODAY, end: null });
  s.incomes.push({ id: 'salary', type: 'fixed', amount: R(850000), floor: null, day: 30, referenceMonth: null, start: TODAY, end: null });
  return s;
}
const rentPaid = tx('p', { amount: R(400000), accountId: 'cc', billId: 'rent', referenceMonth: c('2026-12'), date: d('2026-12-10') });
const salaryReceived = tx('r', { type: 'income', amount: R(850000), accountId: 'cc', incomeId: 'salary', referenceMonth: c('2026-12'), date: TODAY });

function december(s: Snapshot): Step {
  const p = project(s, TODAY, params);
  if (p.type !== 'complete') throw new Error('incomplete');
  return p.steps[0] as Step;
}

describe('project: what happened in the current month before the reported balance', () => {
  it('an overdue bill not marked as paid still leaves the cash', () => {
    expect(december(registeredLateInTheMonth())).toMatchObject({ inflows: 850000, bills: 400000, settledOutflows: 0, monthEndCash: 750000 });
  });

  it('a bill paid before the balance is shown but not taken from the cash again', () => {
    const s = registeredLateInTheMonth();
    s.transactions.push(rentPaid);
    expect(december(s)).toMatchObject({ bills: 0, otherOutflows: 0, settledOutflows: 400000, monthEndCash: 1150000 });
  });

  it('an income received before the balance is shown but not added to the cash again', () => {
    const s = registeredLateInTheMonth();
    s.transactions.push(rentPaid, salaryReceived);
    expect(december(s)).toMatchObject({ inflows: 0, settledInflows: 850000, monthEndCash: 300000 });
  });

  it('an income whose day is before the balance is taken as already in it, and shown', () => {
    const s = registeredLateInTheMonth();
    s.incomes = s.incomes.map((r) => ({ ...r, day: 5 }));
    expect(december(s)).toMatchObject({ inflows: 0, settledInflows: 850000, monthEndCash: -100000 });
  });

  it('a receivable already in the balance is shown too', () => {
    const s = registeredLateInTheMonth();
    s.receivables.push({ id: 'ar', transactionId: 'purchase', amount: R(5000), combinedDate: d('2026-12-20'), paidOffAt: null });
    expect(december(s)).toMatchObject({ settledInflows: 5000, monthEndCash: 750000 });
  });

  it('debt payments stay out of the settled bills, as in the other months', () => {
    const s = registeredLateInTheMonth();
    s.transactions.push(tx('dp', { type: 'debt_payment', amount: R(100), accountId: 'cc', debtId: 'x', date: d('2026-12-05') }));
    expect(december(s).settledOutflows).toBe(0);
  });

  it('the following months have nothing settled', () => {
    const p = project(registeredLateInTheMonth(), TODAY, params);
    expect(p.type === 'complete' && p.steps.slice(1).every((x) => x.settledInflows === 0 && x.settledOutflows === 0)).toBe(true);
  });
});
