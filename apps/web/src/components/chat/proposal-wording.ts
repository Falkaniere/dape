import { cents } from '@dape/core';
import type { ExpensePreview } from '@dape/core';
import { categoryLabel } from '@/categories';
import { shortBrl } from '../money';

/** "Depois disso, cabem R$ 238,10". A purchase that weighs elsewhere says that nothing changes here. */
export function fitsInWords({ before, after }: NonNullable<ExpensePreview['fits']>): { text: string; above: boolean } {
  const above = after < 0;
  if (after === before) return { above, text: above ? `A fatura aberta não muda: continua ${shortBrl(cents(-after))} acima do teto` : `Não muda o que cabe na fatura aberta: ${shortBrl(after)}` };
  return { above, text: above ? `Depois disso, a fatura fica ${shortBrl(cents(-after))} acima do teto` : `Depois disso, cabem ${shortBrl(after)}` };
}

/** "Mercado fica R$ 164,90 acima do teto.", for the category chosen on the card. */
export function overCeilingInWords(category: string | null, { overCeiling }: Pick<ExpensePreview, 'overCeiling'>): string | null {
  const over = overCeiling.find((x) => x.category === category);
  return over ? `${categoryLabel(over.category)} fica ${shortBrl(over.amount)} acima do teto.` : null;
}
