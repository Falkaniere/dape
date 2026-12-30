import { cents, formatBrl } from '@dape/core';
import type { Cents } from '@dape/core';
import type { ItemBatch, PossibleDuplicate } from '@/server/use-cases/documents/batch-items';
import type { BatchView } from '@/server/use-cases/documents/batch-view';
import type { RegistryMatchView } from '@/server/use-cases/proposals/registry-question';
import { dayAndMonth, dayAndShortMonth } from '../day-wording';
import { shortBrl } from '../money';
import { fullMonth } from '../months';

const FIRST_LINES = 5;
const NO_ADJUSTMENT = 'O app não ajusta números para fechar a conta.';

type Document = Pick<BatchView, 'source' | 'statementMonth'>;

export function reviewTitle({ source, statementMonth, items }: Document & Pick<BatchView, 'items'>): string {
  const from = statementMonth !== null ? `da fatura de ${fullMonth(statementMonth).toLowerCase()}` : source === 'spreadsheet' ? 'da planilha' : 'do documento';
  return `Li ${items.length} ${items.length === 1 ? 'linha' : 'linhas'} ${from}`;
}

export function totalLabel({ source, statementMonth }: Document): string {
  if (statementMonth === null) return 'Total do documento';
  return `Total da fatura ${source === 'photo' ? 'na foto' : 'no PDF'}`;
}

/** "18 dez, parcela 3 de 10" */
export function itemDetail({ date, installment }: ItemBatch): string {
  return [date === null ? null : dayAndShortMonth(date), installment === null ? null : `parcela ${installment.number} de ${installment.total}`].filter((p) => p !== null).join(', ');
}

export function duplicateInWords(duplicate: PossibleDuplicate): string {
  if (duplicate.type === 'same_document') return 'Possível repetição: mesmo valor, mesmo dia';
  if (duplicate.similar === null) return 'Possível repetição: já há um lançamento parecido no app';
  return `Possível repetição: parece com “${duplicate.similar.description}”, de ${dayAndShortMonth(duplicate.similar.date)}, que já está no app`;
}

/** "É Aluguel, a conta de R$ 800 que você cadastrou para 20 de janeiro?" */
export function registeredInWords({ kind, name, amount, due_at: dueAt }: RegistryMatchView): string {
  return `É ${name === null ? '' : `${name}, `}a ${kind === 'bill' ? 'conta' : 'renda'} de ${shortBrl(amount)} que você cadastrou para ${dayAndMonth(dueAt)}?`;
}

/** `leftOut`: sum of the unchecked lines. When it is exactly the difference, there is nothing to look for. */
export function differenceInWords(difference: Cents, leftOut: Cents): { title: string; text: string } {
  const title = `Pendência de ${formatBrl(cents(Math.abs(difference)))}.`;
  if (difference === leftOut) return { title, text: `É o que está nas linhas desmarcadas: o documento cobra, mas elas não vão para o app. ${NO_ADJUSTMENT}` };
  if (difference > 0) return { title, text: `${NO_ADJUSTMENT} Pode ser uma linha que não li, uma tarifa ou juros.` };
  return { title, text: `As linhas somam mais que o total. ${NO_ADJUSTMENT} Pode ser um estorno que o app não desconta ou uma linha repetida.` };
}

/** The first lines, plus every one the user has to look at: a duplicate or a question is never behind a button. */
export function visibleItems(items: readonly ItemBatch[]): ItemBatch[] {
  return items.filter((item, i) => i < FIRST_LINES || item.duplicate !== null || item.registered !== null || item.status === 'needs_data');
}

export const linesInWords = (n: number): string => (n === 1 ? '1 lançamento' : `${n} lançamentos`);
