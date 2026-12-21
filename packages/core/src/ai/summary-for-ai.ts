import { formatBrl } from '../money/format-br';
import { cents } from '../types/brands';
import type { ReferenceMonth, CivilDate } from '../types/brands';
import type { Projection } from '../projection/project';
import type { simulatePurchase } from '../projection/simulate-purchase';
import { MONTH_NAMES, canonicalNumbers } from './canonical-numbers';
import type { CanonicalNumber } from './canonical-numbers';

/** 'maio de 2027'. */
export function monthInWords(c: ReferenceMonth): string {
  return `${MONTH_NAMES[Number(c.slice(5, 7)) - 1] as string} de ${c.slice(0, 4)}`;
}

const LISTED_MONTHS_LIMIT = 6;

function monthsList(months: readonly ReferenceMonth[]): string {
  const shown = months.slice(0, LISTED_MONTHS_LIMIT).map(monthInWords);
  const rest = months.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} e mais ${rest}` : shown.join(', ');
}

function withNumbers(text: string, today: CivilDate): { text: string; numbers: CanonicalNumber[] } {
  return { text, numbers: canonicalNumbers(text, today) };
}

/** Short sentences in PT-BR; every number comes from code. `numbers` = exactly the numbers present in `text`. */
export function projectionSummary(p: Projection, today: CivilDate): { text: string; numbers: CanonicalNumber[] } {
  if (p.type === 'incomplete') {
    return withNumbers(`Faltam dados para calcular: ${p.pendingItems.map((x) => x.description).join(' ')}`, today);
  }
  const sentences: string[] = [];
  if (p.exitMonth !== null) sentences.push(`Você sai do buraco em ${monthInWords(p.exitMonth)}.`);
  else if (p.noExitReason === 'grows_debt') sentences.push('Com esse ritmo a dívida cresce, então não existe mês de saída.');
  else sentences.push('Neste ritmo, a saída fica além do horizonte calculado.');

  const first = p.steps[0];
  if (first) {
    sentences.push(
      `No fim de ${monthInWords(first.referenceMonth)}, a posição é ${formatBrl(first.monthEndPosition)} e o caixa é ${formatBrl(first.monthEndCash)}.`,
    );
  }
  const negative = p.steps.filter((d) => d.monthEndCash < 0).map((d) => d.referenceMonth);
  if (negative.length > 0) sentences.push(`O caixa fica negativo em ${monthsList(negative)}.`);
  return withNumbers(sentences.join(' '), today);
}

/** Before and after the simulated purchase; the math comes from `simulatePurchase`. */
export function simulationSummary(
  r: ReturnType<typeof simulatePurchase>,
  today: CivilDate,
): { text: string; numbers: CanonicalNumber[] } {
  if (!r.ok) return withNumbers('Faltam dados para simular esta compra.', today);
  const { before, after, deltaMonths } = r.value;
  const sentences: string[] = [];
  if (before.exitMonth !== null) sentences.push(`Hoje você sai do buraco em ${monthInWords(before.exitMonth)}.`);
  else sentences.push('Hoje não há mês de saída no horizonte calculado.');
  if (after.exitMonth !== null) {
    const delay = deltaMonths === null ? '' : deltaMonths === 0 ? ' (o mesmo mês)' : ` (${deltaMonths} ${Math.abs(deltaMonths) === 1 ? 'mês' : 'months'} ${deltaMonths > 0 ? 'depois' : 'antes'})`;
    sentences.push(`Com essa compra, você sai em ${monthInWords(after.exitMonth)}${delay}.`);
  } else {
    sentences.push('Com essa compra, não há mês de saída no horizonte calculado.');
  }
  if (after.maxDailySpendingForExitMonth !== null && before.exitMonth !== null) {
    sentences.push(
      `Para continuar saindo em ${monthInWords(before.exitMonth)}, gaste no máximo ${formatBrl(cents(after.maxDailySpendingForExitMonth))} por dia.`,
    );
  }
  const newValue = after.negativeCashMonths.filter((m) => !before.negativeCashMonths.includes(m));
  if (newValue.length > 0) sentences.push(`Com a compra, o caixa fica negativo em ${monthsList(newValue)}.`);
  return withNumbers(sentences.join(' '), today);
}
