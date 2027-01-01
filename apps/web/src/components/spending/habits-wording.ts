import type { ReferenceMonth, SpendingHabits } from '@dape/core';
import { categoryLabel } from '@/categories';
import type { CardHabits, Habits } from '@/server/use-cases/spending/get-habits';
import { joined } from '../joined';
import { shortBrl } from '../money';
import { fullMonth } from '../months';

const LARGEST = 3;
const WANTED = 3;
const MOST_REPEATED = 5;

const monthsInWords = (months: readonly ReferenceMonth[]): string => joined(months.map((m) => fullMonth(m).toLowerCase()));

function patternLines({ perCycle, total, categories, uncategorized, firstWeek, recurring }: SpendingHabits): string[] {
  const largest = categories.slice(0, LARGEST).map((x) => `${categoryLabel(x.category)} ${shortBrl(x.amount)}`);
  const more = recurring.length - MOST_REPEATED;
  return [
    `Gasto típico: ${shortBrl(perCycle)} por fatura, sem contar parcelas.`,
    largest.length === 0 ? null : `Onde mais pesou, na soma das 3: ${joined(largest)}.`,
    uncategorized > 0 ? `Ainda sem categoria: ${shortBrl(uncategorized)}.` : null,
    total > 0 ? `Nos primeiros 7 dias de cada fatura: ${shortBrl(firstWeek)} dos ${shortBrl(total)} gastos.` : null,
    recurring.length === 0 ? null
      : `Aparece nas 3 com valor parecido: ${joined([...recurring.slice(0, MOST_REPEATED).map((x) => `${x.description} ${shortBrl(x.amount)}`), ...(more > 0 ? [`mais ${more}`] : [])])}.`,
  ].filter((x) => x !== null).map((x) => `• ${x}`);
}

function cardText({ cardName, statements, missing, perCycle, habits }: CardHabits): string {
  if (habits !== null) return [`Faturas de ${monthsInWords(habits.months)} (${cardName}):`, ...patternLines(habits)].join('\n');
  if (perCycle === null) return `${cardName}: ainda não há uma fatura fechada completa para estimar seus gastos.`;
  const left = WANTED - statements;
  return [
    `${cardName}: seu gasto típico é ${shortBrl(perCycle)} por fatura, sem contar parcelas, com base em ${statements} ${statements === 1 ? 'fatura' : 'faturas'}.`,
    missing.length > 0 ? `${missing.length === 1 ? 'Falta a fatura' : 'Faltam as faturas'} de ${monthsInWords(missing)} para ver o seu padrão.` : `Com mais ${left} ${left === 1 ? 'fatura fechada' : 'faturas fechadas'}, dá para ver o seu padrão.`,
  ].join('\n');
}

/** The patterns in sentences: what already happened, and then the estimate, said to be one. No judgement about the person. */
export function habitsText({ cards, monthEnd }: Habits): string {
  if (cards.length === 0) return 'Para ver o seu padrão de gastos, falta cadastrar um cartão e enviar as faturas dele.';
  const estimate = monthEnd === null || cards.every((c) => c.perCycle === null) ? []
    : [`Estimativa: se continuar assim, ${fullMonth(monthEnd.referenceMonth).toLowerCase()} termina ${monthEnd.endBalance < 0 ? 'em' : 'com'} ${shortBrl(monthEnd.endBalance)}.`];
  return [...cards.map(cardText), ...estimate].join('\n\n');
}
