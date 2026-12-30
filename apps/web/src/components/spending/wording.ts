import { add, cents } from '@dape/core';
import type { Cents, CivilDate } from '@dape/core';
import type { Spending, SpendingItem } from '@/server/use-cases/spending/get-spending';
import { joined } from '../joined';
import { dayAndMonth, weekdayAndDay, weekdayDayAndMonth } from '../day-wording';
import { shortBrl } from '../money';
import { fullMonth } from '../months';

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** What the numbers are about: the closing of each card, or the month when there is no card. */
export function periodInWords({ basis, month, statements }: Spending): string {
  if (basis === 'month') return `Gastos de ${fullMonth(month).toLowerCase()}, fora do cartão`;
  const [only] = statements;
  if (statements.length === 1 && only) return `Fatura que fecha ${weekdayDayAndMonth(only.closesAt)}`;
  return `Faturas abertas: ${joined(statements.map((s) => `${s.cardName} fecha ${dayAndMonth(s.closesAt)}`))}`;
}

/** The answer to "what weighs?": who passed the ceiling or, without it, the largest category. */
export function headline({ categories }: Spending): string {
  const over = categories.filter((c) => c.left !== null && c.left < 0).map((c) => c.label);
  if (over.length === 1) return `${over[0]} passou do teto`;
  if (over.length > 3) return `${over.slice(0, 2).join(', ')} e mais ${over.length - 2} passaram do teto`;
  if (over.length > 1) return `${joined(over)} passaram do teto`;
  const [largest] = categories.filter((c) => c.id !== null && c.spent > 0).sort((a, b) => b.spent - a.spent);
  if (categories.some((c) => c.ceiling !== null)) return 'Nenhuma categoria passou do teto';
  if (largest) return `${largest.label} é o que mais pesa`;
  return categories.some((c) => c.spent > 0) ? 'Falta dizer o que são seus gastos' : 'Nenhum gasto até agora';
}

/** Under the title: what still fits in total, and how much of it the categories above their ceiling already took. */
export function leftInTotal({ left, categories, statements }: Spending): string | null {
  if (left === null) return null;
  const one = statements.length === 1;
  if (left < 0) return `No total, ${one ? 'a fatura passou' : 'as faturas passaram'} ${shortBrl(cents(-left))} do teto.`;
  const fits = `No total, ainda cabem ${shortBrl(left)} ${one ? 'nesta fatura' : 'nas faturas'}.`;
  const over = categories.flatMap((c) => (c.left !== null && c.left < 0 ? [{ label: c.label, excess: cents(-c.left) }] : []));
  if (over.length === 0) return fits;
  const who = over.length > 3 ? 'As categorias acima do teto' : joined(over.map((c) => c.label));
  return `${fits} ${who} já ${over.length === 1 ? 'usou' : 'usaram'} ${shortBrl(add(...over.map((c) => c.excess)))} do espaço das outras.`;
}

/** "Gastos R$ 2.512 + parcelas R$ 1.128 + de Irmão R$ 240 = fatura de R$ 3.880 até hoje" */
export function totalInWords({ basis, statements, totals, people }: Spending): string {
  const shown = people.filter((p) => p.amount !== null);
  const parts: [string, Cents][] = [
    ['parcelas', totals.installments],
    [shown.length === 1 ? `de ${shown[0]?.nickname}` : 'de terceiros', totals.thirdParties],
  ];
  const added = parts.filter(([, amount]) => amount !== 0).map(([label, amount]) => ` + ${label} ${shortBrl(amount)}`).join('');
  const advance = totals.advance > 0 ? ` − já pago ${shortBrl(totals.advance)}` : '';
  const sum = basis === 'month' ? `${shortBrl(totals.owed)} no mês` : `${statements.length > 1 ? 'faturas' : 'fatura'} de ${shortBrl(totals.owed)}`;
  return `Gastos ${shortBrl(totals.spending)}${added}${advance} = ${sum} até hoje`;
}

/** "Hoje, quarta 13", "Terça, 12" or, in another month, "Sábado, 26 de dezembro" */
export function dayHeading(date: CivilDate, today: CivilDate): string {
  if (date === today) return `Hoje, ${weekdayAndDay(date).replace(',', '')}`;
  return capital(date.slice(0, 7) === today.slice(0, 7) ? weekdayAndDay(date) : weekdayDayAndMonth(date));
}

/** What goes under the description: whose it is, or the category; and which installment. */
export function itemDetail({ counterpart, installment, categoryLabel, isRefund }: SpendingItem): string {
  const what = counterpart !== null ? `De ${counterpart}` : installment === null ? categoryLabel : null;
  const part = installment === null ? null : `${what === null ? 'P' : 'p'}arcela ${installment.number} de ${installment.total}`;
  return [isRefund ? 'Estorno' : null, what, part].filter((x) => x !== null).join(', ');
}

const fold = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** By name, category or person, whatever the case and accents. */
export function matches(item: SpendingItem, search: string): boolean {
  return fold(`${item.description} ${itemDetail(item)}`).includes(fold(search.trim()));
}
