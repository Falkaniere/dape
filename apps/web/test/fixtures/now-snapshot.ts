import type { Snapshot } from '@dape/core';
import { TODAY, briefSnapshot, reais } from '../../../../packages/core/test/reference/brief-snapshot';
import { c, d, installment, tx } from '../../../../packages/core/test/projection/helpers';

export { TODAY, reais };

/** Closed cycles at R$ 110,25 per day: the pace that takes the brief's statement to R$ 5.092,75 (11 days still to come). `installments`: also charged in it. */
const CYCLES = [
  { id: 'cycle-nov', date: '2026-10-10', amount: 3307.5, month: '2026-11', closesAt: '2026-10-25', dueAt: '2026-11-05', installments: 0 },
  { id: 'cycle-dec', date: '2026-11-10', amount: 3417.75, month: '2026-12', closesAt: '2026-11-25', dueAt: '2026-12-07', installments: 0 },
  { id: 'cycle-jan', date: '2026-12-10', amount: 3307.5, month: '2027-01', closesAt: '2026-12-25', dueAt: '2027-01-05', installments: 1128 },
];

/** The brief's data with 3 closed statements read from PDFs, all paid. The January balance already had everything. */
export const nowSnapshot: Snapshot = {
  ...briefSnapshot,
  statements: CYCLES.map((x) => ({ id: x.month, cardId: 'card', referenceMonth: c(x.month), closesAt: d(x.closesAt), dueAt: d(x.dueAt), reportedTotal: null })),
  transactions: [
    ...briefSnapshot.transactions.filter((t) => t.id !== 'december' && t.id !== 'payment'),
    ...CYCLES.map((x) => tx(x.id, { cardId: 'card', date: d(x.date), amount: reais(x.amount), source: 'pdf' })),
    ...CYCLES.map((x) => tx(`paid-${x.id}`, { type: 'statement_payment', accountId: 'cc', statementId: x.month, date: d(x.dueAt), amount: reais(x.amount + x.installments) })),
  ],
  installments: [...briefSnapshot.installments, ...CYCLES.map((x) => installment(x.id, 1, 1, reais(x.amount), c(x.month)))],
};

/** The same statement after R$ 730 more: R$ 4.610, R$ 407 above the ceiling. */
export const aboveCeilingSnapshot: Snapshot = {
  ...nowSnapshot,
  transactions: [...nowSnapshot.transactions, tx('store', { cardId: 'card', date: d('2027-01-12'), amount: reais(730) })],
};

/** February has plenty, but January ends R$ 85 below zero. */
export const shortMonthSnapshot: Snapshot = {
  ...nowSnapshot,
  reportedBalances: nowSnapshot.reportedBalances.map((b) => ({ ...b, amount: reais(345) })),
  incomes: nowSnapshot.incomes.map((i) => ({ ...i, amount: reais(12488) })),
};
