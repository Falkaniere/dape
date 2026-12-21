import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { cents, dateCivil, ppm } from '../../src/types/brands';
import { invoicesComputed } from '../../src/projection/effects';
import { project } from '../../src/projection/project';
import type { Projection } from '../../src/projection/project';
import type { Snapshot } from '../../src/projection/snapshot';
import { holidaysBankingNational } from '../../src/calendar/holidays';
import { addDays } from '../../src/calendar/dates';
import type { EntrySnapshot } from '../../src/projection/snapshot';
import { snapshotArbitrary, arbitraryWithoutDebts, Today, entryBase } from './generators';
import type { Period } from '../../src/types/brands';

const RUNS = 1000;
const param = (g: number) => ({ spendingDaily: cents(g), strategySurplus: 'avalanche' as const, horizonMonths: 24 });
const holidays = (a: number) => holidaysBankingNational(a);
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
  it('P3 conservation: inflows − outflows = Δcash, exact to the cent', async () => {
    await fc.assert(
      fc.property(snapshotArbitrary, spending, (s, g) => {
        const { steps } = complete(project(s, Today, param(g)));
        return steps.slice(1).every((deg, i) => {
          const previous = steps[i];
          if (!previous) return false;
          const outflows = deg.commitments + deg.invoicesPaid + deg.paymentsDebt + deg.spendingDailyTotal + deg.otherOutflows;
          return deg.inputs - outflows === deg.cashEndMonth - previous.cashEndMonth;
        });
      }),
      { numRuns: RUNS },
    );
  });

  it('P4 paying the invoice early does not change the position (without debts: with them the surplus changes)', async () => {
    await fc.assert(
      fc.property(arbitraryWithoutDebts, spending, fc.integer({ min: 1, max: 20 }), (s, g, lead) => {
        const target = invoicesComputed(s, holidays).find((f) => f.total > 0);
        fc.pre(target !== undefined);
        if (!target) return true;
        const datePayment = addDays(target.dueAt, -lead);
        fc.pre(datePayment > dateCivil('2026-12-31'));
        const payment: EntrySnapshot = {
          ...entryBase, id: 'pgto', type: 'payment_invoice', value: target.total, valueTotal: target.total,
          date: datePayment, accountId: 'cc', invoiceId: 'f1',
        };
        const withPayment: Snapshot = {
          ...s,
          invoices: [...s.invoices, { id: 'f1', cardId: target.cardId, period: target.period, closesAt: target.closesAt, dueAt: target.dueAt, totalProvided: null }],
          entries: [...s.entries, payment],
        };
        const positions = (x: Snapshot) => complete(project(x, Today, param(g))).steps.map((deg) => deg.positionEndMonth);
        return JSON.stringify(positions(s)) === JSON.stringify(positions(withPayment));
      }),
      { numRuns: RUNS },
    );
  });

  it('P5 undo = never having existed (orphan installments do not count)', async () => {
    await fc.assert(
      fc.property(snapshotArbitrary, spending, fc.nat(), (s, g, i) => {
        fc.pre(s.entries.length > 0);
        const target = s.entries[i % s.entries.length];
        if (!target) return true;
        const withoutTarget: Snapshot = { ...s, entries: s.entries.filter((l) => l.id !== target.id) };
        const withoutTargetAndInInstallments: Snapshot = { ...withoutTarget, installments: s.installments.filter((p) => p.entryId !== target.id) };
        return JSON.stringify(project(withoutTarget, Today, param(g))) === JSON.stringify(project(withoutTargetAndInInstallments, Today, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P6 variable income with a floor of 0 changes nothing', async () => {
    await fc.assert(
      fc.property(snapshotArbitrary, spending, (s, g) => {
        const com: Snapshot = {
          ...s,
          incomes: [...s.incomes, { id: 'gig', type: 'variable', value: null, floor: cents(0), day: null, period: null, start: dateCivil('2026-01-01'), end: null }],
        };
        return JSON.stringify(project(s, Today, param(g))) === JSON.stringify(project(com, Today, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P8 the order of the arrays does not matter', async () => {
    await fc.assert(
      fc.property(snapshotArbitrary, spending, fc.array(fc.nat(), { minLength: 1, maxLength: 8 }), (s, g, seeds) => {
        const b: Snapshot = {
          ...s,
          accounts: shuffle(s.accounts, seeds), balancesProvided: shuffle(s.balancesProvided, seeds),
          entries: shuffle(s.entries, seeds), installments: shuffle(s.installments, seeds),
          commitments: shuffle(s.commitments, seeds), incomes: shuffle(s.incomes, seeds),
          receivable: shuffle(s.receivable, seeds),
        };
        return JSON.stringify(project(s, Today, param(g))) === JSON.stringify(project(b, Today, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P9 determinismo', async () => {
    await fc.assert(
      fc.property(snapshotArbitrary, spending, (s, g) =>
        JSON.stringify(project(s, Today, param(g))) === JSON.stringify(project(s, Today, param(g))),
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
      fc.property(snapshotArbitrary, spending, spending, (s, g1, g2) => {
        const [smaller, larger] = g1 <= g2 ? [g1, g2] : [g2, g1];
        return order(project(s, Today, param(smaller))) <= order(project(s, Today, param(larger)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P2 raising the variable income floor never delays the exit', async () => {
    const withFloor = (s: Snapshot, floor: number): Snapshot => ({
      ...s,
      incomes: [...s.incomes, { id: 'gig', type: 'variable', value: null, floor: cents(floor), day: null, period: null, start: dateCivil('2026-01-01'), end: null }],
    });
    await fc.assert(
      fc.property(snapshotArbitrary, spending, fc.integer({ min: 0, max: 300_000 }), fc.integer({ min: 0, max: 300_000 }), (s, g, a, b) => {
        const [smaller, larger] = a <= b ? [a, b] : [b, a];
        return order(project(withFloor(s, larger), Today, param(g))) <= order(project(withFloor(s, smaller), Today, param(g)));
      }),
      { numRuns: RUNS },
    );
  });

  it('P7 card purchase + full reversal = without the purchase (position, from the reversal month onward)', async () => {
    await fc.assert(
      fc.property(
        arbitraryWithoutDebts, spending, fc.integer({ min: 1000, max: 400_000 }), fc.integer({ min: 1, max: 60 }), fc.integer({ min: 0, max: 45 }),
        (s, g, value, daysPurchase, daysUntilReversal) => {
          const datePurchase = addDays(dateCivil('2026-12-31'), daysPurchase);
          const dateReversal = addDays(datePurchase, daysUntilReversal);
          const purchase: EntrySnapshot = { ...entryBase, id: 'p7-purchase', type: 'expense', value: cents(value), valueTotal: cents(value), date: datePurchase, cardId: 'cart' };
          const reversal: EntrySnapshot = { ...entryBase, id: 'p7-reversal', type: 'reversal', value: cents(value), valueTotal: cents(value), date: dateReversal, cardId: 'cart', reversesId: 'p7-purchase' };
          const com: Snapshot = { ...s, entries: [...s.entries, purchase, reversal] };
          const a = complete(project(s, Today, param(g))).steps;
          const b = complete(project(com, Today, param(g))).steps;
          const since = a.findIndex((x) => x.period === (dateReversal.slice(0, 7) as Period));
          const start = Math.max(0, since);
          return a.slice(start).every((x, i) => x.positionEndMonth === b[start + i]?.positionEndMonth);
        },
      ),
      { numRuns: RUNS },
    );
  });

  it('P10 no false date: a surplus that does not cover the interest gives null / debt_grows', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 100_000, max: 5_000_000 }), fc.integer({ min: 20_000, max: 200_000 }), fc.integer({ min: 0, max: 100_000 }),
        (balanceDebt, rate, income) => {
          const s = snapshotWithADebt(balanceDebt, rate, income);
          const interest1 = Math.floor((balanceDebt * rate + 500_000) / 1_000_000);
          fc.pre(income < interest1);
          const p = complete(project(s, dateCivil('2027-01-01'), { spendingDaily: cents(0), strategySurplus: 'avalanche', horizonMonths: 36 }));
          return p.exitMonth === null && p.noExitReason === 'debt_grows';
        },
      ),
      { numRuns: RUNS },
    );
  });
});

function snapshotWithADebt(balanceDebt: number, rate: number, income: number): Snapshot {
  return {
    accounts: [{ id: 'cc', name: 'Conta', type: 'checking', entersInCash: true, entersInPosition: true }],
    balancesProvided: [
      { accountId: 'cc', debtId: null, date: dateCivil('2026-12-31'), value: cents(0) },
      { accountId: null, debtId: 'rot', date: dateCivil('2026-12-31'), value: cents(balanceDebt) },
    ],
    cards: [], invoices: [], entries: [], installments: [], commitments: [], receivable: [],
    incomes: [{ id: 'r', type: 'fixed', value: cents(income), floor: null, day: 5, period: null, start: dateCivil('2026-01-01'), end: null }],
    debts: [{ id: 'rot', description: 'Rotativo', rate: ppm(rate), paymentPlanned: cents(0), dayDueDate: 15, priority: 1, settledAt: null }],
  };
}
