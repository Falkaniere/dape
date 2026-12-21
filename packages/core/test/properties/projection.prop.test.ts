import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { cents, civilDate, ppm } from '../../src/types/brands';
import { calculatedStatements } from '../../src/projection/effects';
import { project } from '../../src/projection/project';
import type { Projection } from '../../src/projection/project';
import type { Snapshot } from '../../src/projection/snapshot';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { addDays } from '../../src/calendar/dates';
import type { TransactionSnapshot } from '../../src/projection/snapshot';
import { arbitrarySnapshot, debtFreeArbitrary, TODAY, transactionBase } from './generators';
import type { ReferenceMonth } from '../../src/types/brands';

const RUNS = 1000;
const param = (g: number) => ({ dailySpending: cents(g), surplusStrategy: 'avalanche' as const, horizonMonths: 24 });
const holidays = (a: number) => nationalBankHolidays(a);
const spending = fc.integer({ min: 0, max: 10_000 });

const complete = (p: Projection) => {
  if (p.type !== 'complete') throw new Error('incomplete');
  return p;
};

function shuffle<T>(v: T[], seeds: number[]): T[] {
  const r = [...v];
  for (let i = r.length - 1; i > 0; i--) {
    const j = (seeds[i % seeds.length] ?? 0) % (i + 1);
    [r[i], r[j]] = [r[j] as T, r[i] as T];
  }
  return r;
}

describe('projection: properties', () => {
  it('P3 conservation: inflows − outflows = Δcash, to the exact cent', async () => {
    await fc.assert(
      fc.property(arbitrarySnapshot, spending, (s, g) => {
        const { steps } = complete(project(s, TODAY, param(g)));
        return steps.slice(1).every((deg, i) => {
          const previous = steps[i];
          if (!previous) return false;
          const outflows = deg.bills + deg.paidStatements + deg.debtPayments + deg.totalDailySpending + deg.otherOutflows;
          return deg.inflows - outflows === deg.monthEndCash - previous.monthEndCash;
        });
      }),
      { numRuns: RUNS },
    );
  });

  it('P4 paying the statement early does not change the position (no debts: with them the surplus changes)', async () => {
    await fc.assert(
      fc.property(debtFreeArbitrary, spending, fc.integer({ min: 1, max: 20 }), (s, g, leadTime) => {
        const target = calculatedStatements(s, holidays).find((f) => f.total > 0);
        fc.pre(target !== undefined);
        if (!target) return true;
        const paymentDate = addDays(target.dueAt, -leadTime);
        fc.pre(paymentDate > civilDate('2026-12-31'));
        const payment: TransactionSnapshot = {
          ...transactionBase, id: 'pgto', type: 'statement_payment', amount: target.total, totalAmount: target.total,
          date: paymentDate, accountId: 'cc', statementId: 'f1',
        };
        const withPayment: Snapshot = {
          ...s,
          statements: [...s.statements, { id: 'f1', cardId: target.cardId, referenceMonth: target.referenceMonth, closesAt: target.closesAt, dueAt: target.dueAt, reportedTotal: null }],
          transactions: [...s.transactions, payment],
        };
        const positions = (x: Snapshot) => complete(project(x, TODAY, param(g))).steps.map((deg) => deg.monthEndPosition);
        return JSON.stringify(positions(s)) === JSON.stringify(positions(withPayment));
      }),
      { numRuns: RUNS },
    );
  });

  it('P5 undo = never having existed (orphan installments do not count)', async () => {
    await fc.assert(
      fc.property(arbitrarySnapshot, spending, fc.nat(), (s, g, i) => {
        fc.pre(s.transactions.length > 0);
        const target = s.transactions[i % s.transactions.length];
        if (!target) return true;
        const withoutTarget: Snapshot = { ...s, transactions: s.transactions.filter((l) => l.id !== target.id) };
        const withoutTargetAndInInstallments: Snapshot = { ...withoutTarget, installments: s.installments.filter((p) => p.transactionId !== target.id) };
        return JSON.stringify(project(withoutTarget, TODAY, param(g))) === JSON.stringify(project(withoutTargetAndInInstallments, TODAY, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P6 variable income with floor 0 changes nothing', async () => {
    await fc.assert(
      fc.property(arbitrarySnapshot, spending, (s, g) => {
        const withValue: Snapshot = {
          ...s,
          incomes: [...s.incomes, { id: 'bico', type: 'variable', amount: null, floor: cents(0), day: null, referenceMonth: null, start: civilDate('2026-01-01'), end: null }],
        };
        return JSON.stringify(project(s, TODAY, param(g))) === JSON.stringify(project(withValue, TODAY, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P8 the order of the arrays does not matter', async () => {
    await fc.assert(
      fc.property(arbitrarySnapshot, spending, fc.array(fc.nat(), { minLength: 1, maxLength: 8 }), (s, g, seeds) => {
        const b: Snapshot = {
          ...s,
          accounts: shuffle(s.accounts, seeds), reportedBalances: shuffle(s.reportedBalances, seeds),
          transactions: shuffle(s.transactions, seeds), installments: shuffle(s.installments, seeds),
          bills: shuffle(s.bills, seeds), incomes: shuffle(s.incomes, seeds),
          receivables: shuffle(s.receivables, seeds),
        };
        return JSON.stringify(project(s, TODAY, param(g))) === JSON.stringify(project(b, TODAY, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P9 determinismo', async () => {
    await fc.assert(
      fc.property(arbitrarySnapshot, spending, (s, g) =>
        JSON.stringify(project(s, TODAY, param(g))) === JSON.stringify(project(s, TODAY, param(g))),
      ),
      { numRuns: RUNS },
    );
  });

  const order = (p: Projection): string => {
    const r = complete(p).exitMonth;
    return r === null ? '9999-99' : r;
  };

  it('P1 spending less never delays the exit (null = ∞)', async () => {
    await fc.assert(
      fc.property(arbitrarySnapshot, spending, spending, (s, g1, g2) => {
        const [lower, greater] = g1 <= g2 ? [g1, g2] : [g2, g1];
        return order(project(s, TODAY, param(lower))) <= order(project(s, TODAY, param(greater)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P2 raising the variable income floor never delays the exit', async () => {
    const withFloor = (s: Snapshot, floor: number): Snapshot => ({
      ...s,
      incomes: [...s.incomes, { id: 'bico', type: 'variable', amount: null, floor: cents(floor), day: null, referenceMonth: null, start: civilDate('2026-01-01'), end: null }],
    });
    await fc.assert(
      fc.property(arbitrarySnapshot, spending, fc.integer({ min: 0, max: 300_000 }), fc.integer({ min: 0, max: 300_000 }), (s, g, a, b) => {
        const [lower, greater] = a <= b ? [a, b] : [b, a];
        return order(project(withFloor(s, greater), TODAY, param(g))) <= order(project(withFloor(s, lower), TODAY, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P7 card purchase + full reversal = without the purchase (position, from the reversal month onward)', async () => {
    await fc.assert(
      fc.property(
        debtFreeArbitrary, spending, fc.integer({ min: 1000, max: 400_000 }), fc.integer({ min: 1, max: 60 }), fc.integer({ min: 0, max: 45 }),
        (s, g, amount, purchaseDays, daysUntilReversal) => {
          const purchaseDate = addDays(civilDate('2026-12-31'), purchaseDays);
          const reversalDate = addDays(purchaseDate, daysUntilReversal);
          const purchase: TransactionSnapshot = { ...transactionBase, id: 'p7-compra', type: 'expense', amount: cents(amount), totalAmount: cents(amount), date: purchaseDate, cardId: 'cart' };
          const reversal: TransactionSnapshot = { ...transactionBase, id: 'p7-estorno', type: 'reversal', amount: cents(amount), totalAmount: cents(amount), date: reversalDate, cardId: 'cart', reversedId: 'p7-compra' };
          const withValue: Snapshot = { ...s, transactions: [...s.transactions, purchase, reversal] };
          const a = complete(project(s, TODAY, param(g))).steps;
          const b = complete(project(withValue, TODAY, param(g))).steps;
          const since = a.findIndex((x) => x.referenceMonth === (reversalDate.slice(0, 7) as ReferenceMonth));
          const start = Math.max(0, since);
          return a.slice(start).every((x, i) => x.monthEndPosition === b[start + i]?.monthEndPosition);
        },
      ),
      { numRuns: RUNS },
    );
  });

  it('P10 no fake date: a surplus that does not cover the interest gives null / grows_debt', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 100_000, max: 5_000_000 }), fc.integer({ min: 20_000, max: 200_000 }), fc.integer({ min: 0, max: 100_000 }),
        (debtBalance, rate, income) => {
          const s = snapshotWithOneDebt(debtBalance, rate, income);
          const interest1 = Math.floor((debtBalance * rate + 500_000) / 1_000_000);
          fc.pre(income < interest1);
          const p = complete(project(s, civilDate('2027-01-01'), { dailySpending: cents(0), surplusStrategy: 'avalanche', horizonMonths: 36 }));
          return p.exitMonth === null && p.noExitReason === 'grows_debt';
        },
      ),
      { numRuns: RUNS },
    );
  });
});

function snapshotWithOneDebt(debtBalance: number, rate: number, income: number): Snapshot {
  return {
    accounts: [{ id: 'cc', name: 'Conta', type: 'checking', inCash: true, inPosition: true }],
    reportedBalances: [
      { accountId: 'cc', debtId: null, date: civilDate('2026-12-31'), amount: cents(0) },
      { accountId: null, debtId: 'rot', date: civilDate('2026-12-31'), amount: cents(debtBalance) },
    ],
    cards: [], statements: [], transactions: [], installments: [], bills: [], receivables: [],
    incomes: [{ id: 'r', type: 'fixed', amount: cents(income), floor: null, day: 5, referenceMonth: null, start: civilDate('2026-01-01'), end: null }],
    debts: [{ id: 'rot', description: 'Rotativo', rate: ppm(rate), plannedPayment: cents(0), dueDay: 15, priority: 1, paidOffAt: null }],
  };
}
