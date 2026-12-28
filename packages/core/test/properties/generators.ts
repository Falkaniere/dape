import * as fc from 'fast-check';
import { cents, referenceMonth, civilDate, ppm } from '../../src/types/brands';
import type { ReferenceMonth, CivilDate } from '../../src/types/brands';
import { generateInstallments } from '../../src/interest/generate-installments';
import { purchaseStatement } from '../../src/calendar/purchase-statement';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { fromEpochDays, toEpochDays, addMonths } from '../../src/calendar/dates';
import type { TransactionSnapshot, InstallmentSnapshot, Snapshot } from '../../src/projection/snapshot';

/** Valid Snapshot generators for the projection properties. */

export const TODAY: CivilDate = civilDate('2027-01-15');
const ANCHOR: CivilDate = civilDate('2026-12-31');
const base = toEpochDays(ANCHOR);

const comp = (n: number): ReferenceMonth => addMonths(referenceMonth('2027-01'), n);
export const transactionBase: TransactionSnapshot = {
  id: 'base', type: 'expense', amount: cents(1), totalAmount: cents(1), date: ANCHOR, accountId: null, cardId: null,
  destinationAccountId: null, statementId: null, debtId: null, billId: null, referenceMonth: null, incomeId: null,
  receivableId: null, reversedId: null, nInstallments: 1, source: 'manual', externalId: null, description: 'base', category: null, counterpart: null,
};
const txBase = (id: string): TransactionSnapshot => ({ ...transactionBase, id, description: id });

const amount = fc.integer({ min: 100, max: 800_000 });

const specification = fc.record({
  balanceCC: fc.integer({ min: -100_000, max: 1_000_000 }),
  withReserve: fc.boolean(),
  reserveBalance: fc.integer({ min: 0, max: 500_000 }),
  incomes: fc.array(
    fc.oneof(
      fc.record({ type: fc.constant('fixed' as const), amount, day: fc.integer({ min: 1, max: 31 }) }),
      fc.record({ type: fc.constant('one_off' as const), amount, month: fc.integer({ min: 0, max: 11 }) }),
      fc.record({ type: fc.constant('variable' as const), floor: fc.integer({ min: 0, max: 100_000 }) }),
    ),
    { maxLength: 3 },
  ),
  bills: fc.array(
    fc.record({
      amount: fc.integer({ min: 100, max: 300_000 }),
      day: fc.integer({ min: 1, max: 31 }),
      recurrence: fc.constantFrom('monthly' as const, 'yearly' as const),
      month: fc.integer({ min: 1, max: 12 }),
    }),
    { maxLength: 3 },
  ),
  purchases: fc.array(
    fc.record({
      total: fc.integer({ min: 1000, max: 600_000 }),
      n: fc.integer({ min: 1, max: 10 }),
      days: fc.integer({ min: -40, max: 40 }),
      interest: fc.option(fc.integer({ min: 1000, max: 150_000 }), { nil: null }),
    }),
    { maxLength: 3 },
  ),
  upfrontExpenses: fc.array(
    fc.record({ amount: fc.integer({ min: 100, max: 100_000 }), days: fc.integer({ min: 1, max: 70 }) }),
    { maxLength: 3 },
  ),
  debts: fc.array(
    fc.record({
      balance: fc.integer({ min: 10_000, max: 2_000_000 }),
      rate: fc.integer({ min: 10_000, max: 200_000 }),
      planned: fc.integer({ min: 0, max: 100_000 }),
      priority: fc.integer({ min: 0, max: 3 }),
    }),
    { maxLength: 2 },
  ),
  receivables: fc.array(
    fc.record({ amount: fc.integer({ min: 100, max: 100_000 }), days: fc.integer({ min: 1, max: 200 }) }),
    { maxLength: 2 },
  ),
});

export type Specification = typeof specification extends fc.Arbitrary<infer T> ? T : never;

export function buildSnapshot(e: Specification): Snapshot {
  const holidays = (year: number) => nationalBankHolidays(year);
  const s: Snapshot = {
    accounts: [{ id: 'cc', name: 'Conta Itaú', type: 'checking', inCash: true, inPosition: true }],
    reportedBalances: [{ accountId: 'cc', debtId: null, date: ANCHOR, amount: cents(e.balanceCC) }],
    cards: [{ id: 'cart', name: 'Itaú', closingDay: 3, dueDay: 10, paymentAccountId: 'cc', archived: false }],
    statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [],
  };
  if (e.withReserve) {
    s.accounts.push({ id: 'res', name: 'Reserva', type: 'reserve', inCash: false, inPosition: true });
    s.reportedBalances.push({ accountId: 'res', debtId: null, date: ANCHOR, amount: cents(e.reserveBalance) });
  }
  e.incomes.forEach((r, i) => {
    const common = { id: `renda${i}`, start: civilDate('2026-01-01'), end: null };
    if (r.type === 'fixed') s.incomes.push({ ...common, type: 'fixed', amount: cents(r.amount), floor: null, day: r.day, referenceMonth: null });
    else if (r.type === 'one_off') s.incomes.push({ ...common, type: 'one_off', amount: cents(r.amount), floor: null, day: null, referenceMonth: comp(r.month) });
    else s.incomes.push({ ...common, type: 'variable', amount: null, floor: cents(r.floor), day: null, referenceMonth: null });
  });
  e.bills.forEach((c, i) => {
    s.bills.push({
      id: `comp${i}`, description: `Compromisso ${i}`, amount: cents(c.amount), recurrence: c.recurrence,
      dueDay: c.day, dueMonth: c.recurrence === 'yearly' ? c.month : null, start: civilDate('2026-01-01'), end: null,
    });
  });
  e.purchases.forEach((c, i) => {
    const date = fromEpochDays(base + c.days);
    const id = `compra${i}`;
    const fat = purchaseStatement(date, s.cards[0] as NonNullable<(typeof s.cards)[0]>, [], holidays);
    const generated = generateInstallments({ total: cents(c.total), n: c.n, rate: c.interest === null ? null : ppm(c.interest), firstReferenceMonth: fat.referenceMonth });
    s.transactions.push({ ...txBase(id), type: 'expense', amount: cents(c.total), totalAmount: generated.totalAmount, date, cardId: 'cart', nInstallments: c.n });
    generated.installments.forEach((p) => {
      const line: InstallmentSnapshot = { transactionId: id, number: p.number, total: p.total, amount: p.amount, statementId: null, dueAt: null, referenceMonth: p.referenceMonth };
      s.installments.push(line);
    });
  });
  e.upfrontExpenses.forEach((d, i) => {
    s.transactions.push({ ...txBase(`avista${i}`), type: 'expense', amount: cents(d.amount), totalAmount: cents(d.amount), date: fromEpochDays(base + d.days), accountId: 'cc' });
  });
  e.debts.forEach((x, i) => {
    s.debts.push({
      id: `div${i}`, description: `Dívida ${i}`, rate: ppm(x.rate), plannedPayment: cents(x.planned),
      dueDay: 15, priority: x.priority, paidOffAt: null,
    });
    s.reportedBalances.push({ accountId: null, debtId: `div${i}`, date: ANCHOR, amount: cents(x.balance) });
  });
  e.receivables.forEach((a, i) => {
    s.receivables.push({ id: `ar${i}`, transactionId: 'purchase', amount: cents(a.amount), combinedDate: fromEpochDays(base + a.days), paidOffAt: null });
  });
  return s;
}

export const arbitrarySnapshot: fc.Arbitrary<Snapshot> = specification.map(buildSnapshot);
export const debtFreeArbitrary: fc.Arbitrary<Snapshot> = specification.map((e) => buildSnapshot({ ...e, debts: [] }));
export const specArbitrary: fc.Arbitrary<Specification> = specification;
