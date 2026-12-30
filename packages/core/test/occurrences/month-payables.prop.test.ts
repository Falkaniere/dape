import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { addMonths } from '../../src/calendar/dates';
import { monthPayables } from '../../src/occurrences/month-payables';
import { balanceOutlook } from '../../src/projection/balance-outlook';
import type { Snapshot } from '../../src/projection/snapshot';
import { ppm } from '../../src/types/brands';
import { R, c, checkingAccount, creditCard, d, installment, snapshotEmpty, tx } from '../projection/helpers';

const today = d('2027-01-13');
const amount = fc.integer({ min: 1, max: 500_000 }).map(R);
const day = fc.integer({ min: 1, max: 31 });

const scenario = fc.record({
  bills: fc.array(fc.record({ amount, dueDay: day, paid: fc.boolean() }), { maxLength: 4 }),
  debts: fc.array(fc.record({ balance: amount, rate: fc.integer({ min: 0, max: 200_000 }), planned: amount, dueDay: fc.option(day), paid: fc.option(amount) }), { maxLength: 3 }),
  purchases: fc.array(amount, { maxLength: 3 }),
  ahead: fc.array(amount, { maxLength: 2 }),
  /** On the statement of December, that nobody confirmed; `latePaid` is what was paid of it. */
  late: fc.array(amount, { maxLength: 2 }),
  latePaid: fc.option(amount),
});

function snapshot(x: typeof scenario extends fc.Arbitrary<infer T> ? T : never): Snapshot {
  return {
    ...snapshotEmpty(), accounts: [checkingAccount()], cards: [creditCard()],
    statements: [
      { id: 'late', cardId: 'card', referenceMonth: c('2026-12'), closesAt: d('2026-11-25'), dueAt: d('2026-12-07'), reportedTotal: null },
      { id: 'f', cardId: 'card', referenceMonth: c('2027-02'), closesAt: d('2027-01-25'), dueAt: d('2027-02-05'), reportedTotal: null },
    ],
    reportedBalances: [{ accountId: 'cc', debtId: null, date: d('2026-12-01'), amount: R(1) }, { accountId: 'cc', debtId: null, date: today, amount: R(100) }, ...x.debts.map((b, i) => ({ accountId: null, debtId: `d${i}`, date: d('2027-01-01'), amount: b.balance }))],
    bills: x.bills.map((b, i) => ({ id: `b${i}`, description: `b${i}`, amount: b.amount, recurrence: 'monthly' as const, dueDay: b.dueDay, dueMonth: null, start: d('2026-01-01'), end: null })),
    debts: x.debts.map((b, i) => ({ id: `d${i}`, description: `d${i}`, rate: ppm(b.rate), plannedPayment: b.planned, dueDay: b.dueDay, priority: i, paidOffAt: null })),
    installments: x.purchases.map((a, i) => installment(`p${i}`, 1, 1, a, c('2027-02'))),
    transactions: [
      ...x.late.map((a, i) => tx(`l${i}`, { cardId: 'card', date: d('2026-11-10'), amount: a })),
      ...(x.latePaid === null ? [] : [tx('lp', { type: 'statement_payment', accountId: 'cc', statementId: 'late', date: d('2026-12-07'), amount: x.latePaid })]),
      ...x.purchases.map((a, i) => tx(`p${i}`, { cardId: 'card', date: d('2027-01-10'), amount: a })),
      ...x.ahead.map((a, i) => tx(`a${i}`, { accountId: 'cc', date: d('2027-01-20'), amount: a })),
      ...x.bills.flatMap((b, i) => (!b.paid ? [] : [tx(`bp${i}`, { accountId: 'cc', billId: `b${i}`, referenceMonth: c('2027-01'), date: d('2027-01-12'), amount: b.amount })])),
      ...x.debts.flatMap((b, i) => (b.paid === null ? [] : [tx(`dp${i}`, { type: 'debt_payment', accountId: 'cc', debtId: `d${i}`, date: d('2027-01-12'), amount: b.paid })])),
    ],
  };
}

describe('monthPayables and the projection', () => {
  it('ask for the same money in the current and in the next month', () => {
    fc.assert(fc.property(scenario, (x) => {
      const s = snapshot(x);
      const outlook = balanceOutlook(s, today, { cycles: 0, cardsWithoutPace: [], cardSpending: [], accountSpending: [] }, 2);
      if (outlook.type !== 'complete') throw new Error('incomplete');
      const asked = [0, 1].map((k) => monthPayables(s, today, addMonths(c('2027-01'), k)).unpaidTotal);
      expect(asked).toEqual(outlook.steps.map((step) => step.outflows - step.parts.settled));
    }), { numRuns: 300 });
  });
});
