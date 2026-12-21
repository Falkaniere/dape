import { adjustForBusinessDay } from '../calendar/business-day';
import { invoiceDatesDefault, purchaseInvoice } from '../calendar/purchase-invoice';
import type { InvoiceKnown } from '../calendar/purchase-invoice';
import { cents } from '../types/brands';
import type { Cents, Period, DateCivil } from '../types/brands';
import type { HolidaysByYear, EntrySnapshot, Snapshot } from './snapshot';

/**
 * EFFECTS OF ENTRIES ON CASH (rules; only current entries get here)
 *
 * - Expense on an account, in cash: −valueTotal on `date`.
 * - Expense on an account, in installments (boleto or carnê): −installment on each `dueAt` (category `installment_account`).
 * - Expense on a card: no direct effect. The invoice (sum of the period's installments, minus reversal
 *   credits) leaves `paymentAccountId` on the adjusted `dueAt` — UNLESS an `invoice_payment`
 *   already exists for that invoice: then the real payment holds (category `invoice`).
 * - Receita: +valorTotal na `data`.
 * - Transfer: −at the origin, +at the destination (same date).
 * - Invoice payment: −on the account and settles the invoice. It is NOT a new expense.
 * - Debt payment: −on the account (category `payment_debt`); reduces the debt by `debtBalance`.
 * - Reversal: the inverse of the original's effect on the same method. Expense on an account → +value on the reversal date;
 *   expense on a card → credit on the invoice in which the reversal's `date` falls (it can leave the invoice negative,
 *   which is treated as a symmetric credit); income → −value. A reversal without a current original is ignored.
 * - Balance = latest anchor ≤ `until` + movements after the anchor (see `balances.ts`).
 *
 * v1 limitation: a reversal of an installment purchase on an account does not cancel the future installments (use "undo").
 */

export type CategoryMovement = 'invoice' | 'payment_debt' | 'installment_account' | 'other';

/** `+` entra na conta, `−` sai. */
export interface Movement {
  date: DateCivil;
  accountId: string;
  value: Cents;
  category: CategoryMovement;
}

export interface InvoiceComputed {
  cardId: string;
  period: Period;
  invoiceId: string | null;
  closesAt: DateCivil;
  dueAt: DateCivil;
  /** Sum of the charges minus credits; can be negative. */
  total: Cents;
}

function key(cardId: string, period: Period): string {
  return `${cardId}|${period}`;
}

function cardKnown(s: Snapshot, cardId: string): InvoiceKnown[] {
  return s.invoices.filter((f) => f.cardId === cardId);
}

/** Charges per invoice (card × due-date period), with the known dates or the default ones. */
export function invoicesComputed(s: Snapshot, holidaysByYear: HolidaysByYear): InvoiceComputed[] {
  const cards = new Map(s.cards.map((c) => [c.id, c]));
  const byId = new Map(s.entries.map((l) => [l.id, l]));
  const totals = new Map<string, { cardId: string; period: Period; total: number }>();

  const add = (cardId: string, period: Period, value: number): void => {
    const k = key(cardId, period);
    const current = totals.get(k) ?? { cardId, period, total: 0 };
    current.total += value;
    totals.set(k, current);
  };

  const purchasePeriod = (cardId: string, date: DateCivil): Period | null => {
    const card = cards.get(cardId);
    return card ? purchaseInvoice(date, card, cardKnown(s, cardId), holidaysByYear).period : null;
  };

  for (const l of s.entries) {
    if (l.type === 'expense' && l.cardId !== null) {
      const installments = s.installments.filter((p) => p.entryId === l.id);
      if (installments.length > 0) {
        for (const p of installments) add(l.cardId, p.period, p.value);
      } else {
        const comp = purchasePeriod(l.cardId, l.date);
        if (comp !== null) add(l.cardId, comp, l.valueTotal);
      }
    } else if (l.type === 'reversal' && l.reversesId !== null) {
      const original = byId.get(l.reversesId);
      if (original?.type === 'expense' && original.cardId !== null) {
        const comp = purchasePeriod(original.cardId, l.date);
        if (comp !== null) add(original.cardId, comp, -l.valueTotal);
      }
    }
  }

  const result: InvoiceComputed[] = [];
  for (const { cardId, period, total } of totals.values()) {
    const card = cards.get(cardId);
    if (!card) continue;
    const known = cardKnown(s, cardId).find((f) => f.period === period);
    const dates =
      known ?? invoiceDatesDefault(period, card, holidaysByYear(Number(period.slice(0, 4))));
    result.push({
      cardId, period, invoiceId: known?.id ?? null,
      closesAt: dates.closesAt, dueAt: dates.dueAt, total: cents(total),
    });
  }
  return result.sort((a, b) => (a.dueAt < b.dueAt ? -1 : a.dueAt > b.dueAt ? 1 : a.cardId < b.cardId ? -1 : 1));
}

function entryMovements(l: EntrySnapshot, s: Snapshot, byId: Map<string, EntrySnapshot>): Movement[] {
  const movement = (accountId: string, date: DateCivil, value: number, category: CategoryMovement = 'other'): Movement => ({
    date, accountId, value: cents(value), category,
  });
  switch (l.type) {
    case 'revenue':
      return l.accountId === null ? [] : [movement(l.accountId, l.date, l.valueTotal)];
    case 'transfer':
      return l.accountId === null || l.accountDestinationId === null
        ? []
        : [movement(l.accountId, l.date, -l.valueTotal), movement(l.accountDestinationId, l.date, l.valueTotal)];
    case 'payment_invoice':
      return l.accountId === null ? [] : [movement(l.accountId, l.date, -l.valueTotal, 'invoice')];
    case 'payment_debt':
      return l.accountId === null ? [] : [movement(l.accountId, l.date, -l.valueTotal, 'payment_debt')];
    case 'expense': {
      if (l.accountId === null) return []; // card: effect through the invoice
      const installments = s.installments.filter((p) => p.entryId === l.id);
      if (installments.length <= 1 && l.nInstallments <= 1) return [movement(l.accountId, l.date, -l.valueTotal)];
      return installments.map((p) => movement(l.accountId as string, p.dueAt ?? l.date, -p.value, 'installment_account'));
    }
    case 'reversal': {
      const original = l.reversesId === null ? undefined : byId.get(l.reversesId);
      if (original?.accountId == null) return [];
      if (original.type === 'expense') return [movement(original.accountId, l.date, l.valueTotal)];
      if (original.type === 'revenue') return [movement(original.accountId, l.date, -l.valueTotal)];
      return [];
    }
  }
}

/** All account movements (from any account) with `from ≤ date ≤ until`, ordered by date. */
export function cashMovements(
  s: Snapshot,
  de: DateCivil,
  until: DateCivil,
  holidaysByYear: HolidaysByYear,
): Movement[] {
  const byId = new Map(s.entries.map((l) => [l.id, l]));
  const all: Movement[] = s.entries.flatMap((l) => entryMovements(l, s, byId));

  const invoicesPaid = new Set<string>();
  for (const l of s.entries) {
    const f = l.type === 'payment_invoice' && l.invoiceId !== null ? s.invoices.find((x) => x.id === l.invoiceId) : undefined;
    if (f) invoicesPaid.add(key(f.cardId, f.period));
  }
  const cardAccount = new Map(s.cards.map((c) => [c.id, c.accountPaymentId]));
  for (const f of invoicesComputed(s, holidaysByYear)) {
    const accountId = cardAccount.get(f.cardId);
    if (accountId === undefined || f.total === 0 || invoicesPaid.has(key(f.cardId, f.period))) continue;
    all.push({ date: adjustForBusinessDay(f.dueAt, holidaysByYear(Number(f.dueAt.slice(0, 4)))), accountId, value: cents(-f.total), category: 'invoice' });
  }

  return all
    .filter((m) => m.date >= de && m.date <= until)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : a.value - b.value));
}
