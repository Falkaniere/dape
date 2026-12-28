import { addMonths } from '../../src/calendar/dates';
import type { Snapshot, TransactionSnapshot } from '../../src/projection/snapshot';
import type { SpendingEstimates } from '../../src/statement/spending-pace';
import type { ReferenceMonth } from '../../src/types/brands';
import { R, c, checkingAccount, creditCard, d, installment, snapshotEmpty, tx } from '../projection/helpers';

/** The made-up example of docs/redesign/brief.md (13/01/2027). Amounts here are in reais; the snapshot is in cents. */
export const TODAY = d('2027-01-13');
export const reais = (n: number) => R(Math.round(n * 100));

const bill = (id: string, amount: number, dueDay: number) => ({
  id, description: id, amount: reais(amount), recurrence: 'monthly' as const, dueDay, dueMonth: null, start: d('2026-01-01'), end: null,
});
const PAID_BILLS = [bill('Aluguel', 2600, 5), bill('Escola', 1450, 8), bill('Impostos', 620, 10)];
const UNPAID_BILLS = [bill('Luz', 245, 15), bill('Internet', 185, 20)];

const onCard = (id: string, date: string, amount: number, over: Partial<TransactionSnapshot> = {}) =>
  tx(id, { cardId: 'card', date: d(date), amount: reais(amount), ...over });

/** Installments from `first` (on the January statement) to `count`. */
const plan = (id: string, amount: number, first: number, count: number) => ({
  transaction: onCard(id, '2026-06-01', amount * count, { nInstallments: count }),
  installments: Array.from({ length: count - first + 1 }, (_, i) =>
    installment(id, first + i, count, reais(amount), addMonths(c('2027-01'), i))),
});
const PLANS = [plan('Geladeira', 412, 6, 10), plan('Notebook', 436, 8, 12), plan('Curso', 280, 4, 11)];

export const briefSnapshot: Snapshot = {
  ...snapshotEmpty(),
  accounts: [checkingAccount(), checkingAccount('reserve', { name: 'Reserva', type: 'reserve', inCash: false })],
  reportedBalances: [
    { accountId: 'cc', debtId: null, date: TODAY, amount: reais(1245) },
    { accountId: 'reserve', debtId: null, date: TODAY, amount: reais(3000) },
  ],
  cards: [creditCard()],
  statements: [{ id: 'january', cardId: 'card', referenceMonth: c('2027-01'), closesAt: d('2026-12-25'), dueAt: d('2027-01-05'), reportedTotal: reais(5537) }],
  incomes: [{ id: 'salary', type: 'fixed', amount: reais(8488), floor: null, day: 5, referenceMonth: null, start: d('2026-01-01'), end: null }],
  bills: [...PAID_BILLS, ...UNPAID_BILLS],
  transactions: [
    ...PLANS.map((p) => p.transaction),
    onCard('december', '2026-12-10', 4409),
    tx('payment', { type: 'statement_payment', accountId: 'cc', statementId: 'january', date: d('2027-01-05'), amount: reais(5537) }),
    ...PAID_BILLS.map((b) => tx(`paid-${b.id}`, { accountId: 'cc', billId: b.id, referenceMonth: c('2027-01'), date: d('2027-01-11'), amount: b.amount })),
    onCard('groceries', '2027-01-04', 1180, { category: 'mercado' }),
    onCard('eating-out', '2027-01-08', 512, { category: 'restaurantes' }),
    onCard('transport', '2027-01-09', 290, { category: 'transporte' }),
    onCard('health', '2027-01-10', 190, { category: 'saude' }),
    onCard('others', '2027-01-11', 340, { category: 'outros' }),
    onCard('brother', '2027-01-06', 240, { counterpart: 'Irmão', category: 'mercado' }),
  ],
  installments: PLANS.flatMap((p) => p.installments),
};

export const categoryCeilings = new Map([
  ['mercado', reais(1100)], ['restaurantes', reais(450)], ['transporte', reais(380)], ['saude', reais(300)], ['outros', reais(455)],
  ['Saída planejada do casal', reais(150)],
]);

/** Future card spending is GIVEN by the brief: no single pace rule yields these numbers, so they are inputs here (the pace has its own tests). */
const FUTURE_SPENDING: [ReferenceMonth, number][] = [
  [c('2027-02'), 1323], [c('2027-03'), 2446], [c('2027-04'), 2392],
  ...Array.from({ length: 7 }, (_, i): [ReferenceMonth, number] => [addMonths(c('2027-05'), i), 2080]),
  [c('2027-12'), 4200],
];
export const briefEstimates: SpendingEstimates = {
  cycles: 3,
  cardsWithoutPace: [],
  cardSpending: FUTURE_SPENDING.map(([referenceMonth, amount]) => ({ cardId: 'card', referenceMonth, amount: reais(amount) })),
  accountSpending: [],
};
