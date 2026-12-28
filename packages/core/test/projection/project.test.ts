import { describe, expect, it } from 'vitest';
import { project } from '../../src/projection/project';
import type { Step, Projection } from '../../src/projection/project';
import { ppm } from '../../src/types/brands';
import { c, checkingAccount, d, tx, R, snapshotEmpty } from './helpers';
import { golden01, golden02 } from './goldens';

const params = (dailySpending: number) => ({ dailySpending: R(dailySpending), surplusStrategy: 'avalanche' as const });

function complete(p: Projection): Extract<Projection, { type: 'complete' }> {
  if (p.type !== 'complete') throw new Error('projeção incompleta');
  return p;
}
const step = (p: Projection, comp: string): Step => {
  const r = complete(p).steps.find((x) => x.referenceMonth === comp);
  if (!r) throw new Error(`sem degrau ${comp}`);
  return r;
};

describe('project: synthetic golden 01', () => {
  const p = project(golden01(), d('2027-01-01'), params(5000));
  it('January: cash 139000 and position −109000', () => {
    expect(step(p, '2027-01')).toMatchObject({ monthEndCash: 139000, monthEndPosition: -109000 });
  });
  it('February: cash 243000 and position 26000', () => {
    expect(step(p, '2027-02')).toMatchObject({ monthEndCash: 243000, monthEndPosition: 26000 });
  });
  it('the exit month is February 2027', () => expect(complete(p).exitMonth).toBe('2027-02'));
  it('the first step is today\'s reference month and there are 120 by default', () => {
    expect(complete(p).steps[0]?.referenceMonth).toBe('2027-01');
    expect(complete(p).steps).toHaveLength(120);
  });
});

describe('project: alerts and pending items', () => {
  it('improving position with negative cash warns in the right month', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    s.cards.push({ id: 'cart', name: 'Itaú', closingDay: 3, dueDay: 10, paymentAccountId: 'cc', archived: false });
    s.reportedBalances.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), amount: R(0) });
    s.incomes.push({ id: 'r', type: 'fixed', amount: R(100000), floor: null, day: 5, referenceMonth: null, start: d('2027-01-01'), end: null });
    s.transactions.push(tx('tv', { type: 'expense', amount: R(150000), cardId: 'cart', date: d('2026-12-20') }));
    const p = project(s, d('2027-01-01'), params(0));
    expect(step(p, '2027-01').alerts).toContain('negative_cash');
    expect(step(p, '2027-01').monthEndCash).toBe(-50000);
    expect(step(p, '2027-02').alerts).not.toContain('negative_cash');
    expect(step(p, '2027-02').monthEndPosition).toBeGreaterThan(step(p, '2027-01').monthEndPosition);
  });

  it('an account without a reported balance → incomplete, never a guess', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    const p = project(s, d('2027-01-01'), params(0));
    expect(p).toEqual({
      type: 'incomplete',
      pendingItems: [{ type: 'account_without_balance', id: 'cc', description: 'Qual é o saldo de Conta Itaú?' }],
    });
  });

  it('income received with a different amount raises an income_divergent alert and does not duplicate the inflow', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    s.reportedBalances.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), amount: R(0) });
    s.incomes.push({ id: 'r', type: 'fixed', amount: R(520000), floor: null, day: 5, referenceMonth: null, start: d('2027-01-01'), end: null });
    s.transactions.push(tx('rec', { type: 'income', amount: R(500000), accountId: 'cc', incomeId: 'r', referenceMonth: c('2027-01'), date: d('2027-01-06') }));
    const p = project(s, d('2027-01-10'), params(0));
    expect(step(p, '2027-01').alerts).toContain('divergent_income');
    expect(step(p, '2027-01').monthEndCash).toBe(500000);
    expect(step(p, '2027-01').inflows).toBe(500000);
  });

  it('the reserve enters the position and not the cash', () => {
    const s = golden01();
    const without = complete(project(s, d('2027-01-01'), params(5000)));
    s.accounts.push({ id: 'res', name: 'Reserva', type: 'reserve', inCash: false, inPosition: true });
    s.reportedBalances.push({ accountId: 'res', debtId: null, date: d('2026-12-31'), amount: R(100000) });
    const withValue = complete(project(s, d('2027-01-01'), params(5000)));
    expect(withValue.steps[0]?.monthEndPosition).toBe((without.steps[0]?.monthEndPosition ?? 0) + 100000);
    expect(withValue.steps[0]?.monthEndCash).toBe(without.steps[0]?.monthEndCash);
  });

  it('with no exit month within the horizon, reports the reason', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    s.reportedBalances.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), amount: R(-1000) });
    const p = complete(project(s, d('2027-01-01'), { ...params(100), horizonMonths: 12 }));
    expect(p.exitMonth).toBeNull();
    expect(p.noExitReason).toBe('horizonte');
    expect(p.steps).toHaveLength(12);
  });
});

describe('project: synthetic golden 02 (debt with interest)', () => {
  const p = project(golden02(), d('2027-03-01'), params(3000));
  it.each([
    ['2027-03', { debtInterest: 43500, debtPayments: 107000, surplus: 77000, monthEndCash: 20000, monthEndPosition: -216500 }],
    ['2027-04', { debtInterest: 34293, debtPayments: 210000, surplus: 180000, monthEndCash: 20000, monthEndPosition: -40793 }],
    ['2027-05', { debtInterest: 8815, debtPayments: 69608, surplus: 177000, monthEndCash: 157392, monthEndPosition: 157392 }],
  ])('%s confere com a conta feita à mão', (comp, expected) => {
    expect(step(p, comp)).toMatchObject(expected);
  });
  it('exit month is May 2027', () => expect(complete(p).exitMonth).toBe('2027-05'));
});

describe('project: debts', () => {
  const revolvingWith = (planned: number | null, rate: number | null) => {
    const s = golden02();
    s.debts = [{ id: 'revolving', description: 'Rotativo', rate: rate === null ? null : ppm(rate), plannedPayment: planned === null ? null : R(planned), dueDay: 15, priority: 1, paidOffAt: null }];
    return s;
  };
  it('revolving 5,000 at 14.5% with low income: the debt grows, no exit date', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    s.reportedBalances.push({ accountId: 'cc', debtId: null, date: d('2027-02-28'), amount: R(0) });
    s.reportedBalances.push({ accountId: null, debtId: 'rot', date: d('2027-02-28'), amount: R(500000) });
    s.incomes.push({ id: 'r', type: 'fixed', amount: R(60000), floor: null, day: 5, referenceMonth: null, start: d('2027-01-01'), end: null });
    s.debts.push({ id: 'rot', description: 'Rotativo', rate: ppm(145000), plannedPayment: R(0), dueDay: 15, priority: 1, paidOffAt: null });
    const p = complete(project(s, d('2027-03-01'), { ...params(0), horizonMonths: 24 }));
    expect(p.exitMonth).toBeNull();
    expect(p.noExitReason).toBe('grows_debt');
    expect(p.steps[0]?.alerts).toContain('grows_debt');
  });
  it('a debt without a rate, without a balance or without a planned payment → incomplete', () => {
    expect(project(revolvingWith(30000, null), d('2027-03-01'), params(3000))).toMatchObject({
      type: 'incomplete', pendingItems: [{ type: 'debt_without_rate', id: 'revolving' }],
    });
    expect(project(revolvingWith(null, 145000), d('2027-03-01'), params(3000))).toMatchObject({
      type: 'incomplete', pendingItems: [{ type: 'debt_without_payment', id: 'revolving' }],
    });
    const withoutBalance = revolvingWith(30000, 145000);
    withoutBalance.reportedBalances = withoutBalance.reportedBalances.filter((a) => a.debtId === null);
    expect(project(withoutBalance, d('2027-03-01'), params(3000))).toMatchObject({
      type: 'incomplete', pendingItems: [{ type: 'debt_without_balance', id: 'revolving' }],
    });
  });
  it('a paid-off debt is ignored', () => {
    const s = revolvingWith(null, null);
    s.debts = s.debts.map((x) => ({ ...x, paidOffAt: d('2027-02-01') }));
    expect(project(s, d('2027-03-01'), params(3000)).type).toBe('complete');
  });
  it('a real debt payment in the month replaces the planned one and reduces the balance', () => {
    const s = golden02();
    s.transactions.push(tx('pago', { type: 'debt_payment', amount: R(30000), accountId: 'cc', debtId: 'revolving', date: d('2027-03-01') }));
    const p = complete(project(s, d('2027-03-01'), params(3000)));
    // opening balance = 300000 − 30000; interest = 270000 × 14.5% = 39150; planned remainder = 0; the surplus includes the real payment
    expect(p.steps[0]?.debtInterest).toBe(39150);
  });
});
