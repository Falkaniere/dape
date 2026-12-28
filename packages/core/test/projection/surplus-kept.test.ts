import { describe, expect, it } from 'vitest';
import { ppm } from '../../src/types/brands';
import { project } from '../../src/projection/project';
import type { Snapshot } from '../../src/projection/snapshot';
import { R, checkingAccount, d, snapshotEmpty } from './helpers';

describe("project with surplusStrategy 'keep'", () => {
  it('the surplus stays in the balance; the debt only gets its planned payment', () => {
    const s: Snapshot = {
      ...snapshotEmpty(),
      accounts: [checkingAccount()],
      reportedBalances: [
        { accountId: 'cc', debtId: null, date: d('2027-01-13'), amount: R(1000) },
        { accountId: null, debtId: 'div', date: d('2027-01-13'), amount: R(100000) },
      ],
      incomes: [{ id: 'i', type: 'fixed', amount: R(5000), floor: null, day: 20, referenceMonth: null, start: d('2026-01-01'), end: null }],
      debts: [{ id: 'div', description: 'Empréstimo', rate: ppm(0), plannedPayment: R(500), dueDay: 10, priority: 1, paidOffAt: null }],
    };
    const p = project(s, d('2027-01-13'), { dailySpending: R(0), surplusStrategy: 'keep', horizonMonths: 2 });
    if (p.type !== 'complete') throw new Error('incomplete');
    expect(p.steps.map((x) => [x.monthEndCash, x.debtPayments])).toEqual([[5500, 500], [10000, 500]]);
  });
});
