import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, paceEstimates, leavingStatements, referenceMonthOf, statementDefaultDates, nationalBankHolidays, statementOutlook } from '../../src/index';
import type { Cents, Snapshot, TransactionSnapshot } from '../../src/index';
import { R, c, checkingAccount, creditCard, d, snapshotEmpty, tx } from '../projection/helpers';

const DAY_ZERO = d('2026-08-01');
const day = fc.integer({ min: 0, max: 200 }).map((n) => addDays(DAY_ZERO, n));
const MONTHS = ['2026-12', '2027-01', '2027-02', '2027-03'].map(c);

const purchase = fc.record({ date: day, amount: fc.integer({ min: 1, max: 500_000 }), card: fc.constantFrom('a', 'b', null), other: fc.boolean() });
const payment = fc.record({ date: day, amount: fc.integer({ min: 1, max: 500_000 }), month: fc.constantFrom(...MONTHS), account: fc.constantFrom('cc', 'reserve') });

const scenario = fc.record({
  closingDay: fc.integer({ min: 1, max: 31 }), dueDay: fc.integer({ min: 1, max: 31 }),
  anchor: fc.integer({ min: 0, max: 20 }), balance: fc.integer({ min: -500_000, max: 900_000 }), salaryDay: fc.integer({ min: 1, max: 31 }),
  purchases: fc.array(purchase, { maxLength: 25 }), payments: fc.array(payment, { maxLength: 4 }),
});

const TODAY = d('2027-01-13');

function build(e: typeof scenario extends fc.Arbitrary<infer T> ? T : never): Snapshot {
  const card = creditCard('a', { closingDay: e.closingDay, dueDay: e.dueDay });
  const transactions: TransactionSnapshot[] = [
    ...e.purchases.map((p, i) => tx(`p${i}`, { date: p.date, amount: R(p.amount), cardId: p.card, accountId: p.card === null ? 'cc' : null, counterpart: p.other ? 'Ana' : null })),
    ...e.payments.map((p, i) => tx(`f${i}`, { type: 'statement_payment', date: p.date, amount: R(p.amount), accountId: p.account, statementId: p.month })),
  ];
  return {
    ...snapshotEmpty(), transactions,
    accounts: [checkingAccount(), checkingAccount('reserve', { type: 'reserve', inCash: false })],
    reportedBalances: ['cc', 'reserve'].map((accountId) => ({ accountId, debtId: null, date: addDays(TODAY, -e.anchor), amount: R(e.balance) })),
    cards: [card, creditCard('b')],
    statements: MONTHS.map((m) => ({ id: m, cardId: 'a', referenceMonth: m, ...statementDefaultDates(m, card, nationalBankHolidays(Number(m.slice(0, 4)))), reportedTotal: null })),
    incomes: [{ id: 'i', type: 'fixed', amount: R(500_000), floor: null, day: e.salaryDay, referenceMonth: null, start: d('2026-01-01'), end: null }],
  };
}

describe('statementOutlook (properties)', () => {
  it('always answers, the parts add up, nothing is negative and the ceiling closes', () => {
    fc.assert(fc.property(scenario, (e) => {
      const s = build(e);
      const o = statementOutlook(s, TODAY, paceEstimates(s, TODAY, 12));
      if (o.type !== 'complete') throw new Error(o.type);
      for (const [i, step] of o.steps.entries()) {
        const parts = Object.values(step.parts) as Cents[];
        expect(parts.reduce((t, v) => t + v, 0)).toBe(step.outflows);
        expect(Math.min(...parts)).toBeGreaterThanOrEqual(0);
        const previous = o.steps[i - 1];
        if (previous) expect(step.endBalance).toBe(previous.endBalance + step.inflows - step.outflows);
      }
      const { income, previousBalance, otherOutflows } = o.ceilingParts;
      expect(o.ceiling).toBe(income + previousBalance - otherOutflows);
      expect(o.left).toBe(o.ceiling - o.current);
      const { spending, installments, thirdParties } = o.currentParts;
      expect(spending + installments + thirdParties).toBe(o.current);
      const open = (id: string, month: string) => o.statements.some((x) => x.cardId === id && x.referenceMonth === month);
      const others = leavingStatements(s, TODAY, nationalBankHolidays).filter((f) => referenceMonthOf(f.dueAt) === o.referenceMonth && !open(f.cardId, f.referenceMonth));
      expect(o.current).toBe([...o.statements.map((x) => x.current), ...others.map((x) => x.owed)].reduce((t, v) => t + v, 0));
      expect(o.perDay * Math.max(1, o.daysToClose)).toBeLessThanOrEqual(Math.max(0, o.left));
    }), { numRuns: 200 });
  });
});
