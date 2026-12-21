import { formatBrl, parseBrlAmount } from '@dape/core';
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
  return extraction.lines.map((l) => ({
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
