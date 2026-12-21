import type { Period, DateCivil } from '../types/brands';
import { adjustForBusinessDay } from './business-day';
import { periodOf, addMonths, lastDayValid } from './dates';

export interface InvoiceKnown {
  id: string;
  period: Period;
  closesAt: DateCivil;
  dueAt: DateCivil;
}

export interface DaysCard {
  dayClosing: number;
  dayDueDate: number;
}

type HolidaysByYear = (year: number) => ReadonlySet<DateCivil>;

const SEARCH_LIMIT = 24;

/**
 * Default dates of an invoice. The period is the month of the DUE date.
 * Due date: last valid day of the month, adjusted to a business day.
 * Closing: in the same month if closingDay < dueDay; otherwise in the previous month. It is not adjusted.
 */
export function invoiceDatesDefault(
  c: Period,
  card: DaysCard,
  holidays: ReadonlySet<DateCivil>,
): { closesAt: DateCivil; dueAt: DateCivil } {
  const dueAt = adjustForBusinessDay(lastDayValid(c, card.dayDueDate), holidays);
  const closingMonth = card.dayClosing < card.dayDueDate ? c : addMonths(c, -1);
  return { closesAt: lastDayValid(closingMonth, card.dayClosing), dueAt };
}

/**
 * A purchase falls on the first invoice with `purchaseDate < closesAt`: a purchase ON the closing day goes to the
 * next one (🔶 to be confirmed with the real golden). Uses the dates from `known` when the period exists there.
 */
export function purchaseInvoice(
  datePurchase: DateCivil,
  card: DaysCard,
  known: readonly InvoiceKnown[],
  holidaysByYear: HolidaysByYear,
): { period: Period; closesAt: DateCivil; dueAt: DateCivil; invoiceId: string | null } {
  let period = periodOf(datePurchase);
  for (let i = 0; i < SEARCH_LIMIT; i++, period = addMonths(period, 1)) {
    const knownInvoice = known.find((f) => f.period === period);
    const { closesAt, dueAt } =
      knownInvoice ?? invoiceDatesDefault(period, card, holidaysByYear(Number(period.slice(0, 4))));
    if (datePurchase < closesAt) return { period, closesAt, dueAt, invoiceId: knownInvoice?.id ?? null };
  }
  throw new Error('Nenhuma fatura encontrada para a compra (datas de fatura inconsistentes)');
}
