import { holidaysBankingNational } from '../calendar/holidays';
import { cents } from '../types/brands';
import type { Cents } from '../types/brands';
import { invoicesComputed } from '../projection/effects';
import type { Snapshot } from '../projection/snapshot';

/**
 * Compares the computed total (sum of the invoice's installments, minus reversals) with the total reported by the bank.
 * `difference` = reported − computed (null if there is no reported total). Unknown invoice → zeros.
 */
export function reconcileInvoice(
  invoiceId: string,
  s: Snapshot,
): { computed: Cents; provided: Cents | null; difference: Cents | null } {
  const invoice = s.invoices.find((f) => f.id === invoiceId);
  if (!invoice) return { computed: cents(0), provided: null, difference: null };
  const found = invoicesComputed(s, holidaysBankingNational).find(
    (f) => f.cardId === invoice.cardId && f.period === invoice.period,
  );
  const computed = found?.total ?? cents(0);
  const provided = invoice.totalProvided;
  return { computed, provided, difference: provided === null ? null : cents(provided - computed) };
}
