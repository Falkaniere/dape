import { formatBrl, parseBrlAmount, parseDateText, referenceMonthOf, toEpochDays } from '@dape/core';
import type { CivilDate, ReferenceMonth } from '@dape/core';
import type { TransactionInput } from '../../validation/transaction-input';
import type { Extraction, ExtractedLine } from './extraction-schema';

export interface LineForProposal {
  input: TransactionInput;
  documentInstallment: { number: number; total: number } | null;
}

const INSTALLMENT = /(\d{1,3})\s*(?:\/|de)\s*(\d{1,3})/i;

/** "PARC 03/10", "3 de 10" → { number: 3, total: 10 }. Inconsistent (0, or number > total) → null. */
export function parseDocumentInstallment(text: string | null): { number: number; total: number } | null {
  if (text === null) return null;
  const m = INSTALLMENT.exec(text);
  if (!m) return null;
  const [number, total] = [Number(m[1]), Number(m[2])];
  return number >= 1 && total >= 2 && number <= total ? { number, total } : null;
}

function lineType(direction: ExtractedLine['direction'], documentType: Extraction['document_type']): TransactionInput['type'] {
  if (direction !== 'credit') return 'expense';
  return documentType === 'card_statement' ? 'reversal' : 'income';
}

/** Each line becomes the SAME input as the form and the AI (`TransactionInput`); the interpreter is `createProposal` (core). */
export function linesToInputs(extraction: Extraction, paymentMethodId: string | null): LineForProposal[] {
  return spendingLines(extraction).map((l) => ({
    input: {
      type: lineType(l.direction, extraction.document_type),
      amount_text: l.amount_text,
      description: l.description,
      date_text: l.date_text,
      payment_method_id: paymentMethodId,
      destination_id: null,
      installments_text: null,
      interest_text: null,
      category: null,
      reversed_transaction_id: null,
      link_id: null,
      nickname_counterpart: null,
    },
    documentInstallment: parseDocumentInstallment(l.installment_text),
  }));
}

/**
 * Month of the due date printed on a card statement: the statement its lines belong to.
 * A due date without a year takes the one closest to today.
 */
export function statementMonthOf(extraction: Extraction, today: CivilDate): ReferenceMonth | null {
  if (extraction.document_type !== 'card_statement') return null;
  const due = closestDate(extraction.due_date_text, today);
  return due === null ? null : referenceMonthOf(due);
}

export interface CardSuggestion {
  name: string;
  closingDay: number | null;
  dueDay: number | null;
}

/** What a card statement says about the card itself, to fill the registration the user confirms. */
export function cardSuggestionOf(extraction: Extraction, today: CivilDate): CardSuggestion | null {
  if (extraction.document_type !== 'card_statement') return null;
  const day = (text: string | null): number | null => {
    const date = closestDate(text, today);
    return date === null ? null : Number(date.slice(8, 10));
  };
  return { name: extraction.issuer_text?.trim().slice(0, 80) ?? '', closingDay: day(extraction.closing_text), dueDay: day(extraction.due_date_text) };
}

function closestDate(text: string | null, today: CivilDate): CivilDate | null {
  if (text === null) return null;
  const distance = (date: CivilDate): number => Math.abs(toEpochDays(date) - toEpochDays(today));
  const readings = (['past', 'future'] as const).flatMap((preference) => {
    const d = parseDateText(text, today, preference);
    return d.ok ? [d.value] : [];
  });
  return readings.sort((a, b) => distance(a) - distance(b))[0] ?? null;
}

/** On a card statement, paying the last one and the balance it left are not new spending. */
function spendingLines(extraction: Extraction): ExtractedLine[] {
  if (extraction.document_type !== 'card_statement') return extraction.lines;
  return extraction.lines.filter((l) => l.kind !== 'payment' && l.kind !== 'previous_balance');
}

function sumOf(lines: ExtractedLine[], kind: ExtractedLine['kind']): number {
  return lines.filter((l) => l.kind === kind).reduce((sum, l) => {
    // Payments and refunds are often printed with a minus sign; the kind already says which way they go.
    const amount = parseBrlAmount(l.amount_text.replace(/[-−]/g, '').trim());
    return amount.ok ? sum + amount.value : sum;
  }, 0);
}

/** What a card statement charges that the app does not record, told to the user with amounts computed by code. */
export function leftOutWarnings(extraction: Extraction): string[] {
  if (extraction.document_type !== 'card_statement') return [];
  const carried = sumOf(extraction.lines, 'previous_balance') - sumOf(extraction.lines, 'payment');
  const refunded = sumOf(extraction.lines, 'refund');
  const money = (value: number): string => formatBrl(value as Parameters<typeof formatBrl>[0]);
  return [
    carried > 0 ? `Ficou um saldo da fatura anterior de ${money(carried)} que não entra nos lançamentos. Anote em Contas se ainda for pagar.` : null,
    refunded > 0 ? `Há estorno de ${money(refunded)} que o app não desconta sozinho: o valor da fatura aqui pode ficar maior que o real.` : null,
  ].filter((w): w is string => w !== null);
}

export type Reconciliation =
  | { type: 'without_total' }
  | { type: 'reconciled'; total: string }
  | { type: 'difference'; total: string; sum: string; difference: string; warning: string };

/** Sum of the readable lines (credit subtracts) against the document's `total_text`. The math and the text come from code. */
export function reconcileBatch(extraction: Extraction): Reconciliation {
  const total = extraction.total_text === null ? null : parseBrlAmount(extraction.total_text);
  if (total === null || !total.ok) return { type: 'without_total' };
  let sum = 0;
  let unreadable = 0;
  for (const l of extraction.lines) {
    const v = parseBrlAmount(l.amount_text);
    if (!v.ok) {
      unreadable++;
      continue;
    }
    sum += l.direction === 'credit' ? -v.value : v.value;
  }
  const difference = total.value - sum;
  if (difference === 0 && unreadable === 0) return { type: 'reconciled', total: formatBrl(total.value) };
  const real = formatBrl(Math.abs(difference) as typeof total.value);
  const warning = unreadable > 0
    ? `A soma das linhas lidas não fecha com o total do documento (${formatBrl(total.value)}); ${unreadable} linha(s) sem valor legível. Confira antes de confirmar.`
    : `A soma das linhas não fecha com o total do documento: faltam ou sobram ${real}. Confira antes de confirmar.`;
  return { type: 'difference', total: formatBrl(total.value), sum: formatBrl(Math.abs(sum) as typeof total.value), difference: difference < 0 ? `-${real}` : real, warning };
}
