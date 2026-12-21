import { describe, expect, it } from 'vitest';
import { project } from '../../src/projection/project';
import type { Step, Projection } from '../../src/projection/project';
import { ppm } from '../../src/types/brands';
import { c, checkingAccount, d, entry, R, snapshotEmpty } from './helpers';
import { golden01, golden02 } from './goldens';

const params = (spendingDaily: number) => ({ spendingDaily: R(spendingDaily), strategySurplus: 'avalanche' as const });

function complete(p: Projection): Extract<Projection, { type: 'complete' }> {
  if (p.type !== 'complete') throw new Error('incomplete projection');
  return p;
}
const step = (p: Projection, comp: string): Step => {
  const r = complete(p).steps.find((x) => x.period === comp);
  if (!r) throw new Error(`sem degrau ${comp}`);
  return r;
};

describe('project: synthetic golden 01', () => {
  const p = project(golden01(), d('2027-01-01'), params(5000));
  it('January: cash 139000 and position −109000', () => {
    expect(step(p, '2027-01')).toMatchObject({ cashEndMonth: 139000, positionEndMonth: -109000 });
  });
  it('February: cash 243000 and position 26000', () => {
    expect(step(p, '2027-02')).toMatchObject({ cashEndMonth: 243000, positionEndMonth: 26000 });
  });
  it('the exit month is February 2027', () => expect(complete(p).exitMonth).toBe('2027-02'));
  it('the first step is today\'s period and there are 120 by default', () => {
    expect(complete(p).steps[0]?.period).toBe('2027-01');
    expect(complete(p).steps).toHaveLength(120);
  });
});

describe('project: alerts and pending items', () => {
  it('a position improving with negative cash warns in the right month', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    s.cards.push({ id: 'cart', name: 'Itaú', dayClosing: 3, dayDueDate: 10, accountPaymentId: 'cc' });
    s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), value: R(0) });
    s.incomes.push({ id: 'r', type: 'fixed', value: R(100000), floor: null, day: 5, period: null, start: d('2027-01-01'), end: null });
    s.entries.push(entry('tv', { type: 'expense', value: R(150000), cardId: 'cart', date: d('2026-12-20') }));
    const p = project(s, d('2027-01-01'), params(0));
    expect(step(p, '2027-01').alerts).toContain('cash_negative');
    expect(step(p, '2027-01').cashEndMonth).toBe(-50000);
    expect(step(p, '2027-02').alerts).not.toContain('cash_negative');
    expect(step(p, '2027-02').positionEndMonth).toBeGreaterThan(step(p, '2027-01').positionEndMonth);
  });

  it('an account without a provided balance → incomplete, never a guess', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    const p = project(s, d('2027-01-01'), params(0));
    expect(p).toEqual({
      type: 'incomplete',
      pendings: [{ type: 'account_without_balance', id: 'cc', description: 'Qual é o saldo de Conta Itaú?' }],
    });
  });

  it('income received with a different value raises an income_divergent alert and does not duplicate the entry', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), value: R(0) });
    s.incomes.push({ id: 'r', type: 'fixed', value: R(520000), floor: null, day: 5, period: null, start: d('2027-01-01'), end: null });
    s.entries.push(entry('rec', { type: 'revenue', value: R(500000), accountId: 'cc', incomeId: 'r', period: c('2027-01'), date: d('2027-01-06') }));
    const p = project(s, d('2027-01-10'), params(0));
    expect(step(p, '2027-01').alerts).toContain('income_divergent');
    expect(step(p, '2027-01').cashEndMonth).toBe(500000);
    expect(step(p, '2027-01').inputs).toBe(500000);
  });

  it('the reserve enters the position and not the cash', () => {
    const s = golden01();
    const sem = complete(project(s, d('2027-01-01'), params(5000)));
    s.accounts.push({ id: 'res', name: 'Reserva', type: 'reserve', entersInCash: false, entersInPosition: true });
    s.balancesProvided.push({ accountId: 'res', debtId: null, date: d('2026-12-31'), value: R(100000) });
    const com = complete(project(s, d('2027-01-01'), params(5000)));
    expect(com.steps[0]?.positionEndMonth).toBe((sem.steps[0]?.positionEndMonth ?? 0) + 100000);
    expect(com.steps[0]?.cashEndMonth).toBe(sem.steps[0]?.cashEndMonth);
  });

  it('without an exit month in the horizon it reports the reason', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), value: R(-1000) });
    const p = complete(project(s, d('2027-01-01'), { ...params(100), horizonMonths: 12 }));
    expect(p.exitMonth).toBeNull();
    expect(p.noExitReason).toBe('horizon');
    expect(p.steps).toHaveLength(12);
  });
});

describe('project: synthetic golden 02 (debt with interest)', () => {
  const p = project(golden02(), d('2027-03-01'), params(3000));
  it.each([
    ['2027-03', { interestDebt: 43500, paymentsDebt: 107000, surplus: 77000, cashEndMonth: 20000, positionEndMonth: -216500 }],
    ['2027-04', { interestDebt: 34293, paymentsDebt: 210000, surplus: 180000, cashEndMonth: 20000, positionEndMonth: -40793 }],
    ['2027-05', { interestDebt: 8815, paymentsDebt: 69608, surplus: 177000, cashEndMonth: 157392, positionEndMonth: 157392 }],
  ])('%s confere com a conta feita à mão', (comp, expected) => {
    expect(step(p, comp)).toMatchObject(expected);
  });
  it('exit month in May 2027', () => expect(complete(p).exitMonth).toBe('2027-05'));
});

describe('project: debts', () => {
  const revolvingWith = (planned: number | null, rate: number | null) => {
    const s = golden02();
    s.debts = [{ id: 'revolving', description: 'Rotativo', rate: rate === null ? null : ppm(rate), paymentPlanned: planned === null ? null : R(planned), dayDueDate: 15, priority: 1, settledAt: null }];
    return s;
  };
  it('revolving credit of 5,000 at 14.5% with low income: the debt grows, no exit date', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2027-02-28'), value: R(0) });
    s.balancesProvided.push({ accountId: null, debtId: 'rot', date: d('2027-02-28'), value: R(500000) });
    s.incomes.push({ id: 'r', type: 'fixed', value: R(60000), floor: null, day: 5, period: null, start: d('2027-01-01'), end: null });
    s.debts.push({ id: 'rot', description: 'Rotativo', rate: ppm(145000), paymentPlanned: R(0), dayDueDate: 15, priority: 1, settledAt: null });
    const p = complete(project(s, d('2027-03-01'), { ...params(0), horizonMonths: 24 }));
    expect(p.exitMonth).toBeNull();
    expect(p.noExitReason).toBe('debt_grows');
    expect(p.steps[0]?.alerts).toContain('debt_grows');
  });
  it('a debt without a rate, without a balance or without a planned payment → incomplete', () => {
    expect(project(revolvingWith(30000, null), d('2027-03-01'), params(3000))).toMatchObject({
      type: 'incomplete', pendings: [{ type: 'debt_without_rate', id: 'revolving' }],
    });
    expect(project(revolvingWith(null, 145000), d('2027-03-01'), params(3000))).toMatchObject({
      type: 'incomplete', pendings: [{ type: 'debt_without_payment', id: 'revolving' }],
    });
    const withoutBalance = revolvingWith(30000, 145000);
    withoutBalance.balancesProvided = withoutBalance.balancesProvided.filter((a) => a.debtId === null);
    expect(project(withoutBalance, d('2027-03-01'), params(3000))).toMatchObject({
      type: 'incomplete', pendings: [{ type: 'debt_without_balance', id: 'revolving' }],
    });
  });
  it('a settled debt is ignored', () => {
    const s = revolvingWith(null, null);
    s.debts = s.debts.map((x) => ({ ...x, settledAt: d('2027-02-01') }));
    expect(project(s, d('2027-03-01'), params(3000)).type).toBe('complete');
  });
  it('a real debt payment in the month replaces the planned one and reduces the balance', () => {
    const s = golden02();
    s.entries.push(entry('paid', { type: 'payment_debt', value: R(30000), accountId: 'cc', debtId: 'revolving', date: d('2027-03-01') }));
    const p = complete(project(s, d('2027-03-01'), params(3000)));
    // opening balance = 300000 − 30000; interest = 270000 × 14.5% = 39150; planned remaining = 0; the surplus includes the real payment
    expect(p.steps[0]?.interestDebt).toBe(39150);
  });
});
