import { addMonths, formatRate } from '@dape/core';
import type { BalanceImpact, Cents, Ppm, PurchaseComparison, PurchaseOption, ReferenceMonth } from '@dape/core';
import type { OutlookEstimate } from '@/server/use-cases/get-outlook';
import { joined } from '../joined';
import { shortBrl } from '../money';
import { monthFrom } from '../months';
import { missingFromEstimate } from '../outlook/wording';

/** A purchase compared by the core, with what the user said and what the app assumed. */
export interface PurchaseSimulation {
  comparison: PurchaseComparison;
  amount: Cents;
  paidWith: 'card' | 'account';
  /** What the user said about paying in installments; null when it is the app's example. */
  said: { nInstallments: number } | null;
  /** Interest the user said, used in the installments whoever chose their number. */
  rate: Ppm | null;
  estimate: OutlookEstimate;
}

export interface PurchaseRow {
  how: string;
  note: string | null;
  /** `amount` is null when no negative month gets worse. */
  worst: { months: string; amount: string | null; negative: boolean };
  back: string;
  /** The balance comes back after it would without the purchase. */
  later: boolean;
}

const isNegative = ({ alreadyNegative, runsOut }: BalanceImpact['turns']): boolean => alreadyNegative || runsOut !== null;

function backInWords({ turns }: BalanceImpact, { from, until }: PurchaseComparison): string {
  if (!isNegative(turns)) return 'nenhum mês negativo';
  if (turns.recovers === null) return `não volta até ${monthFrom(from, until)}`;
  const again = turns.runsOutAgain === null ? '' : `, e fica negativo de novo em ${monthFrom(from, turns.runsOutAgain)}`;
  return `${monthFrom(from, turns.recovers)}${again}`;
}

function worstInWords({ lowest: { months, endBalance } }: BalanceImpact, from: ReferenceMonth): PurchaseRow['worst'] {
  return { months: joined(months.map((m) => monthFrom(from, m))), amount: shortBrl(endBalance), negative: endBalance < 0 };
}

function howInWords({ kind, nInstallments, installment, date }: PurchaseOption, { comparison: { from }, paidWith }: PurchaseSimulation): string {
  const method = paidWith === 'card' ? 'no cartão' : 'na conta';
  if (kind === 'installments') return `${nInstallments}x de ${shortBrl(installment)}, agora`;
  return kind === 'now' ? `À vista ${method}, agora` : `À vista ${method} em ${monthFrom(from, date.slice(0, 7) as ReferenceMonth)}`;
}

/** A negative balance that comes back after `without` does, or never. */
function comesBackLater({ turns }: BalanceImpact, without: BalanceImpact): boolean {
  if (!isNegative(turns)) return false;
  if (!isNegative(without.turns)) return true;
  if (without.turns.recovers === null) return false;
  return turns.recovers === null || turns.recovers > without.turns.recovers;
}

/** The payment falls after the last month: the comparison did not see it. */
const isUnseen = (o: PurchaseOption): boolean => o.firstMonth === null;

/** Under the way of buying: that it is the app's example, or how the month of a later payment ends. */
function noteOf({ kind, firstMonth }: PurchaseOption, { comparison, said, rate }: PurchaseSimulation): string | null {
  const { from, later } = comparison;
  if (kind === 'installments') return said !== null ? null : rate ? 'exemplo' : 'exemplo sem juros';
  if (kind !== 'later') return null;
  const ends = firstMonth === null ? null : `${monthFrom(from, firstMonth.referenceMonth)} termina ${firstMonth.endBalance < 0 ? 'em' : 'com'} ${shortBrl(firstMonth.endBalance)}`;
  return [later === 'found' ? 'primeiro mês em que cabe' : null, ends].filter((x) => x !== null).join(', ') || null;
}

/** One row for not buying and one for each way of buying, in the order of the core: nothing is ranked. */
export function purchaseRows(simulation: PurchaseSimulation): PurchaseRow[] {
  const { comparison } = simulation;
  const { from, without, options } = comparison;
  return [
    { how: 'Sem a compra', note: 'para comparar', worst: worstInWords(without, from), back: backInWords(without, comparison), later: false },
    ...options.map((o): PurchaseRow => {
      if (isUnseen(o)) {
        return { how: howInWords(o, simulation), note: null, worst: { months: 'fora desta projeção', amount: null, negative: false }, back: `o pagamento cai depois de ${monthFrom(from, comparison.until)}`, later: false };
      }
      const atOnce = o.turns.alreadyNegative && !without.turns.alreadyNegative ? 'fica negativo na hora; volta: ' : '';
      const kept = !o.worsens && o.lowest.endBalance < 0;
      return {
        how: howInWords(o, simulation), note: noteOf(o, simulation),
        worst: kept ? { months: 'não piora o negativo', amount: null, negative: false } : worstInWords(o, from), back: `${atOnce}${backInWords(o, comparison)}`,
        later: comesBackLater(o, without),
      };
    }),
  ];
}

function withoutInWords({ without: { turns }, from, until }: PurchaseComparison): string {
  const last = monthFrom(from, until);
  if (!isNegative(turns)) return `Sem a compra, nenhum mês termina negativo até ${last}.`;
  const again = turns.runsOutAgain === null ? '' : ` e de novo em ${monthFrom(from, turns.runsOutAgain)}`;
  if (turns.runsOut === null) {
    return `Sem a compra, seu saldo já está negativo e ${turns.recovers === null ? `não volta ao azul até ${last}` : `volta ao azul em ${monthFrom(from, turns.recovers)}${again === '' ? '' : `, mas fica negativo${again}`}`}.`;
  }
  const start = monthFrom(from, turns.runsOut);
  if (turns.recovers === null) return `Sem a compra, seu saldo já fica negativo em ${start} e não volta ao azul até ${last}.`;
  const end = addMonths(turns.recovers, -1);
  return `Sem a compra, seu saldo já fica negativo ${end === turns.runsOut ? `em ${start}` : `de ${start} a ${monthFrom(from, end)}`}${again}.`;
}

/** Buying now worsens and waiting does not: each half is said. Null when it is not that clear a split. */
function nowAgainstLater({ comparison: { from, without } }: PurchaseSimulation, seen: readonly PurchaseOption[]): string | null {
  const now = seen.filter((o) => o.kind !== 'later');
  const later = seen.find((o) => o.kind === 'later');
  if (later === undefined || later.worsens || now.length === 0 || !now.every((o) => o.worsens)) return null;
  const month = monthFrom(from, later.date.slice(0, 7) as ReferenceMonth);
  return isNegative(without.turns)
    ? `Comprando agora, os meses no negativo pioram. Em ${month}, não.`
    : `Comprando agora, o saldo fica negativo. Em ${month}, nenhum mês fica negativo.`;
}

/** The answer in two sentences. Never yes or no: what it does to the balance. */
export function purchaseVerdict(simulation: PurchaseSimulation): { verdict: string; context: string } {
  const { comparison } = simulation;
  const seen = comparison.options.filter((o) => !isUnseen(o));
  const worse = seen.filter((o) => o.worsens).length;
  const verdict = worse === 0 ? 'Nenhuma opção deixa o saldo negativo nem piora um mês que já é.'
    : worse === seen.length ? 'Em todas as opções, o saldo fica negativo ou pior do que já estava.'
    : nowAgainstLater(simulation, seen) ?? 'Depende de como e quando.';
  return { verdict, context: withoutInWords(comparison) };
}

export function purchaseLead(simulation: PurchaseSimulation): string {
  const { verdict, context } = purchaseVerdict(simulation);
  return `${verdict} ${context}`;
}

/** What the user said, what the app assumed and what is estimated. */
export function purchaseNotes({ comparison, amount, said, rate, estimate }: PurchaseSimulation): { label: string; text: string }[] {
  const plan = comparison.options.find((o) => o.kind === 'installments');
  const times = plan === undefined ? null : `${plan.nInstallments}x de ${shortBrl(plan.installment)}`;
  const interest = rate ? `, com juros de ${formatRate(rate)}` : '';
  const lastInstallment = plan?.firstMonth ? addMonths(plan.firstMonth.referenceMonth, plan.nInstallments - 1) : null;
  const last = monthFrom(comparison.from, comparison.until);
  return [
    { label: 'Fato', text: `o preço de ${shortBrl(amount)}${said !== null && times !== null ? ` em ${plan?.nInstallments}x` : ''}${interest}, que você disse.` },
    ...(times === null || (said !== null && interest !== '') ? [] : [{
      label: said === null ? 'Exemplo' : 'Atenção',
      text: `${said === null && interest === '' ? `${plan?.nInstallments}x sem juros` : `${times}${interest === '' ? ' é sem juros' : interest}`}. Confirme as parcelas com a loja.`,
    }]),
    ...(lastInstallment !== null && lastInstallment > comparison.until ? [{ label: 'Depois', text: `as parcelas vão até ${monthFrom(comparison.from, lastInstallment)}, além desta conta.` }] : []),
    ...(comparison.later === 'none' ? [{ label: 'Mais tarde', text: `à vista, essa compra não cabe em nenhum mês até ${last} sem faltar dinheiro.` }] : []),
    {
      label: 'Estimativa',
      text: [
        `pior mês e volta ao azul, ${estimate.hasPace ? 'se você continuar gastando como agora' : 'só com o que já está anotado'}. Vale o saldo no fim de cada mês.`, ...missingFromEstimate(estimate),
      ].join(' '),
    },
  ];
}

/** The whole comparison as text: what stays in the conversation after the table is gone. */
export function purchaseText(simulation: PurchaseSimulation): string {
  const rows = purchaseRows(simulation).map(({ how, note, worst, back }, i) => {
    const lowest = worst.amount === null ? worst.months : `pior mês ${worst.months}, ${worst.amount}`;
    // The first row is the comparison itself: its note says nothing outside the table.
    const extra = i === 0 || note === null ? '' : ` ${note.charAt(0).toUpperCase()}${note.slice(1)}.`;
    return `${how}: ${lowest}. Volta ao azul: ${back}.${extra}`;
  });
  return [purchaseLead(simulation), ...rows, ...purchaseNotes(simulation).map(({ label, text }) => `${label}: ${text}`)].join('\n');
}
