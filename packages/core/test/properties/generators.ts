import * as fc from 'fast-check';
import { cents, period, dateCivil, ppm } from '../../src/types/brands';
import type { Period, DateCivil } from '../../src/types/brands';
import { generateInstallments } from '../../src/interest/generate-installments';
import { purchaseInvoice } from '../../src/calendar/purchase-invoice';
import { holidaysBankingNational } from '../../src/calendar/holidays';
import { daysEpoch, forDaysEpoch, addMonths } from '../../src/calendar/dates';
import type { EntrySnapshot, InstallmentSnapshot, Snapshot } from '../../src/projection/snapshot';

/** Valid Snapshot generators for the projection properties. */

export const Today: DateCivil = dateCivil('2027-01-15');
const Anchor: DateCivil = dateCivil('2026-12-31');
const base = forDaysEpoch(Anchor);

const comp = (n: number): Period => addMonths(period('2027-01'), n);
export const entryBase: EntrySnapshot = {
  id: 'base', type: 'expense', value: cents(1), valueTotal: cents(1), date: Anchor, accountId: null, cardId: null,
  accountDestinationId: null, invoiceId: null, debtId: null, commitmentId: null, period: null, incomeId: null,
  receivableId: null, reversesId: null, nInstallments: 1, source: 'manual', idExternal: null, description: 'base',
};
const makeEntry = (id: string): EntrySnapshot => ({ ...entryBase, id, description: id });

const value = fc.integer({ min: 100, max: 800_000 });

const specification = fc.record({
  balanceCC: fc.integer({ min: -100_000, max: 1_000_000 }),
  withReserve: fc.boolean(),
  balanceReserve: fc.integer({ min: 0, max: 500_000 }),
  incomes: fc.array(
    fc.oneof(
      fc.record({ type: fc.constant('fixed' as const), value, day: fc.integer({ min: 1, max: 31 }) }),
      fc.record({ type: fc.constant('oneOff' as const), value, month: fc.integer({ min: 0, max: 11 }) }),
      fc.record({ type: fc.constant('variable' as const), floor: fc.integer({ min: 0, max: 100_000 }) }),
    ),
    { maxLength: 3 },
  ),
  commitments: fc.array(
    fc.record({
      value: fc.integer({ min: 100, max: 300_000 }),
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
  expensesCashPayment: fc.array(
    fc.record({ value: fc.integer({ min: 100, max: 100_000 }), days: fc.integer({ min: 1, max: 70 }) }),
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
  receivable: fc.array(
    fc.record({ value: fc.integer({ min: 100, max: 100_000 }), days: fc.integer({ min: 1, max: 200 }) }),
    { maxLength: 2 },
  ),
});

export type Specification = typeof specification extends fc.Arbitrary<infer T> ? T : never;

export function buildSnapshot(e: Specification): Snapshot {
  const holidays = (year: number) => holidaysBankingNational(year);
  const s: Snapshot = {
    accounts: [{ id: 'cc', name: 'Conta Itaú', type: 'checking', entersInCash: true, entersInPosition: true }],
    balancesProvided: [{ accountId: 'cc', debtId: null, date: Anchor, value: cents(e.balanceCC) }],
    cards: [{ id: 'cart', name: 'Itaú', dayClosing: 3, dayDueDate: 10, accountPaymentId: 'cc' }],
    invoices: [], entries: [], installments: [], commitments: [], incomes: [], receivable: [], debts: [],
  };
  if (e.withReserve) {
    s.accounts.push({ id: 'res', name: 'Reserva', type: 'reserve', entersInCash: false, entersInPosition: true });
    s.balancesProvided.push({ accountId: 'res', debtId: null, date: Anchor, value: cents(e.balanceReserve) });
  }
  e.incomes.forEach((r, i) => {
    const common = { id: `income${i}`, start: dateCivil('2026-01-01'), end: null };
    if (r.type === 'fixed') s.incomes.push({ ...common, type: 'fixed', value: cents(r.value), floor: null, day: r.day, period: null });
    else if (r.type === 'oneOff') s.incomes.push({ ...common, type: 'oneOff', value: cents(r.value), floor: null, day: null, period: comp(r.month) });
    else s.incomes.push({ ...common, type: 'variable', value: null, floor: cents(r.floor), day: null, period: null });
  });
  e.commitments.forEach((c, i) => {
    s.commitments.push({
      id: `comp${i}`, description: `Compromisso ${i}`, value: cents(c.value), recurrence: c.recurrence,
      dayDueDate: c.day, monthDueDate: c.recurrence === 'yearly' ? c.month : null, start: dateCivil('2026-01-01'), end: null,
    });
  });
  e.purchases.forEach((c, i) => {
    const date = daysEpoch(base + c.days);
    const id = `purchase${i}`;
    const invoice = purchaseInvoice(date, s.cards[0] as NonNullable<(typeof s.cards)[0]>, [], holidays);
    const gen = generateInstallments({ total: cents(c.total), n: c.n, rate: c.interest === null ? null : ppm(c.interest), firstPeriod: invoice.period });
    s.entries.push({ ...makeEntry(id), type: 'expense', value: cents(c.total), valueTotal: gen.valueTotal, date, cardId: 'cart', nInstallments: c.n });
    gen.installments.forEach((p) => {
      const line: InstallmentSnapshot = { entryId: id, number: p.number, total: p.total, value: p.value, invoiceId: null, dueAt: null, period: p.period };
      s.installments.push(line);
    });
  });
  e.expensesCashPayment.forEach((d, i) => {
    s.entries.push({ ...makeEntry(`cashPayment${i}`), type: 'expense', value: cents(d.value), valueTotal: cents(d.value), date: daysEpoch(base + d.days), accountId: 'cc' });
  });
  e.debts.forEach((x, i) => {
    s.debts.push({
      id: `div${i}`, description: `Dívida ${i}`, rate: ppm(x.rate), paymentPlanned: cents(x.planned),
      dayDueDate: 15, priority: x.priority, settledAt: null,
    });
    s.balancesProvided.push({ accountId: null, debtId: `div${i}`, date: Anchor, value: cents(x.balance) });
  });
  e.receivable.forEach((a, i) => {
    s.receivable.push({ id: `ar${i}`, value: cents(a.value), dateCombined: daysEpoch(base + a.days), settledAt: null });
  });
  return s;
}

export const snapshotArbitrary: fc.Arbitrary<Snapshot> = specification.map(buildSnapshot);
export const arbitraryWithoutDebts: fc.Arbitrary<Snapshot> = specification.map((e) => buildSnapshot({ ...e, debts: [] }));
export const specificationArbitrary: fc.Arbitrary<Specification> = specification;
