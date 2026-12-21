import { formatBR } from '../money/format-br';
import { cents } from '../types/brands';
import type { Period, DateCivil } from '../types/brands';
import type { Projection } from '../projection/project';
import type { simulatePurchase } from '../projection/simulate-purchase';
import { MONTHS_NAMES, numbersCanonical } from './numbers-canonical';
import type { NumberCanonical } from './numbers-canonical';

/** 'maio de 2027'. */
export function monthBySpelledOut(c: Period): string {
  return `${MONTHS_NAMES[Number(c.slice(5, 7)) - 1] as string} de ${c.slice(0, 4)}`;
}

const MONTHS_LISTED_LIMIT = 6;

function monthsList(months: readonly Period[]): string {
  const shown = months.slice(0, MONTHS_LISTED_LIMIT).map(monthBySpelledOut);
  const rest = months.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} e mais ${rest}` : shown.join(', ');
}

function withNumbers(text: string, today: DateCivil): { text: string; numbers: NumberCanonical[] } {
  return { text, numbers: numbersCanonical(text, today) };
}

/** Short sentences in PT-BR; every number comes from the code. `numbers` = exactly the numbers present in `text`. */
export function summaryProjection(p: Projection, today: DateCivil): { text: string; numbers: NumberCanonical[] } {
  if (p.type === 'incomplete') {
    return withNumbers(`Faltam dados para calcular: ${p.pendings.map((x) => x.description).join(' ')}`, today);
  }
  const phrases: string[] = [];
  if (p.exitMonth !== null) phrases.push(`Você sai do buraco em ${monthBySpelledOut(p.exitMonth)}.`);
  else if (p.noExitReason === 'debt_grows') phrases.push('Com esse ritmo a dívida cresce, então não existe mês de saída.');
  else phrases.push('Neste ritmo, a saída fica além do horizonte calculado.');

  const first = p.steps[0];
  if (first) {
    phrases.push(
      `No fim de ${monthBySpelledOut(first.period)}, a posição é ${formatBR(first.positionEndMonth)} e o caixa é ${formatBR(first.cashEndMonth)}.`,
    );
  }
  const negative = p.steps.filter((d) => d.cashEndMonth < 0).map((d) => d.period);
  if (negative.length > 0) phrases.push(`O caixa fica negativo em ${monthsList(negative)}.`);
  return withNumbers(phrases.join(' '), today);
}

/** Before and after the simulated purchase; the math comes from `simulatePurchase`. */
export function summarySimulation(
  r: ReturnType<typeof simulatePurchase>,
  today: DateCivil,
): { text: string; numbers: NumberCanonical[] } {
  if (!r.ok) return withNumbers('Faltam dados para simular esta compra.', today);
  const { before, after, deltaMonths } = r.value;
  const phrases: string[] = [];
  if (before.exitMonth !== null) phrases.push(`Hoje você sai do buraco em ${monthBySpelledOut(before.exitMonth)}.`);
  else phrases.push('Hoje não há mês de saída no horizonte calculado.');
  if (after.exitMonth !== null) {
    const delay = deltaMonths === null ? '' : deltaMonths === 0 ? ' (o mesmo mês)' : ` (${deltaMonths} ${Math.abs(deltaMonths) === 1 ? 'mês' : 'meses'} ${deltaMonths > 0 ? 'depois' : 'antes'})`;
    phrases.push(`Com essa compra, você sai em ${monthBySpelledOut(after.exitMonth)}${delay}.`);
  } else {
    phrases.push('Com essa compra, não há mês de saída no horizonte calculado.');
  }
  if (after.spendingDailyMaxForExitMonth !== null && before.exitMonth !== null) {
    phrases.push(
      `Para continuar saindo em ${monthBySpelledOut(before.exitMonth)}, gaste no máximo ${formatBR(cents(after.spendingDailyMaxForExitMonth))} por dia.`,
    );
  }
  const newValue = after.monthsCashNegative.filter((m) => !before.monthsCashNegative.includes(m));
  if (newValue.length > 0) phrases.push(`Com a compra, o caixa fica negativo em ${monthsList(newValue)}.`);
  return withNumbers(phrases.join(' '), today);
}
