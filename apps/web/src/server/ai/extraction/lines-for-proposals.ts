import { formatBR, parseValueBR } from '@dape/core';
import type { InputEntry } from '../../validation/input-entry';
import type { Extraction, LineExtracted } from './schema-extraction';

export interface LineForProposal {
  input: InputEntry;
  documentInstallment: { number: number; total: number } | null;
}

const Installment = /(\d{1,3})\s*(?:\/|de)\s*(\d{1,3})/i;

/** "PARC 03/10", "3 de 10" → { number: 3, total: 10 }. Inconsistent (0, or number > total) → null. */
export function documentParseInstallment(text: string | null): { number: number; total: number } | null {
  if (text === null) return null;
  const m = Installment.exec(text);
  if (!m) return null;
  const [number, total] = [Number(m[1]), Number(m[2])];
  return number >= 1 && total >= 2 && number <= total ? { number, total } : null;
}

function lineType(nature: LineExtracted['nature'], typeDocument: Extraction['type_document']): InputEntry['type'] {
  if (nature !== 'credit') return 'expense';
  return typeDocument === 'invoice_card' ? 'reversal' : 'revenue';
}

/** Each line becomes the SAME input as the form and the AI (`InputEntry`); whoever interprets it is `createProposal` (core). */
export function linesForInputs(extraction: Extraction, methodId: string | null): LineForProposal[] {
  return extraction.lines.map((l) => ({
    input: {
      type: lineType(l.nature, extraction.type_document),
      value_text: l.value_text,
      description: l.description,
      date_text: l.date_text,
      method_id: methodId,
      destination_id: null,
      installments_text: null,
      interest_text: null,
      category: null,
      reverses_entry_id: null,
      link_id: null,
      counterparty_nickname: null,
    },
    documentInstallment: documentParseInstallment(l.installment_text),
  }));
}

export type Reconciliation =
  | { type: 'without_total' }
  | { type: 'reconciled'; total: string }
  | { type: 'difference'; total: string; sum: string; difference: string; notice: string };

/** Sum of the readable lines (credit subtracts) against the document's `total_text`. The math and the text come from the code. */
export function reconcileBatch(extraction: Extraction): Reconciliation {
  const total = extraction.total_text === null ? null : parseValueBR(extraction.total_text);
  if (total === null || !total.ok) return { type: 'without_total' };
  let sum = 0;
  let illegible = 0;
  for (const l of extraction.lines) {
    const v = parseValueBR(l.value_text);
    if (!v.ok) {
      illegible++;
      continue;
    }
    sum += l.nature === 'credit' ? -v.value : v.value;
  }
  const difference = total.value - sum;
  if (difference === 0 && illegible === 0) return { type: 'reconciled', total: formatBR(total.value) };
  const real = formatBR(Math.abs(difference) as typeof total.value);
  const notice = illegible > 0
    ? `A soma das linhas lidas não fecha com o total do documento (${formatBR(total.value)}); ${illegible} linha(s) sem valor legível. Confira antes de confirmar.`
    : `A soma das linhas não fecha com o total do documento: faltam ou sobram ${real}. Confira antes de confirmar.`;
  return { type: 'difference', total: formatBR(total.value), sum: formatBR(Math.abs(sum) as typeof total.value), difference: difference < 0 ? `-${real}` : real, notice };
}
