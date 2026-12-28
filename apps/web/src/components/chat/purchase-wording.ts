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
  said: { nInstallments: number; rate: Ppm | null } | null;
  estimate: OutlookEstimate;
}

export interface PurchaseRow {
  how: string;
  note: string | null;
  /** `amount` is null when no negative month gets worse. */
  worst: { months: string; amount: string | null; negative: boolean };
  back: string;
}

const isNegative = ({ alreadyNegative, runsOut }: BalanceImpact['turns']): boolean => alreadyNegative || runsOut !== null;

function backInWords({ turns }: BalanceImpact, { from, until }: PurchaseComparison): string {
  if (!isNegative(turns)) return 'não fica negativo';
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

/** One row for not buying and one for each way of buying, in the order of the core: nothing is ranked. */
export function purchaseRows(simulation: PurchaseSimulation): PurchaseRow[] {
  const { comparison } = simulation;
  const { from, without, options, later } = comparison;
  return [
    { how: 'Sem a compra', note: 'para comparar', worst: worstInWords(without, from), back: backInWords(without, comparison) },
    ...options.map((o): PurchaseRow => {
      const kept = !o.worsens && o.lowest.endBalance < 0;
      const ends = o.kind === 'later' && o.firstMonth !== null
        ? `, e ${monthFrom(from, o.firstMonth.referenceMonth)} termina ${o.firstMonth.endBalance < 0 ? 'em' : 'com'} ${shortBrl(o.firstMonth.endBalance)}` : '';
      return {
        how: howInWords(o, simulation), note: o.kind === 'later' && later === 'found' ? 'primeiro mês em que cabe' : null,
        worst: kept ? { months: 'nenhum mês negativo piora', amount: null, negative: false } : worstInWords(o, from), back: `${backInWords(o, comparison)}${ends}`,
      };
    }),
  ];
}

function withoutInWords({ without: { turns }, from, until }: PurchaseComparison): string {
  const last = monthFrom(from, until);
  if (!isNegative(turns)) return `Sem a compra, seu saldo não fica negativo até ${last}.`;
  const again = turns.runsOutAgain === null ? '' : ` e de novo em ${monthFrom(from, turns.runsOutAgain)}`;
  if (turns.runsOut === null) {
    return `Sem a compra, seu saldo já está negativo e ${turns.recovers === null ? `não volta ao azul até ${last}` : `volta ao azul em ${monthFrom(from, turns.recovers)}`}.`;
  }
  const start = monthFrom(from, turns.runsOut);
  if (turns.recovers === null) return `Sem a compra, seu saldo já fica negativo em ${start} e não volta ao azul até ${last}.`;
  const end = addMonths(turns.recovers, -1);
  return `Sem a compra, seu saldo já fica negativo ${end === turns.runsOut ? `em ${start}` : `de ${start} a ${monthFrom(from, end)}`}${again}.`;
}

/** The answer in two sentences. Never yes or no: what it does to the balance. */
export function purchaseLead({ comparison }: PurchaseSimulation): string {
  const worse = comparison.options.filter((o) => o.worsens).length;
  const verdict = worse === 0 ? 'Nenhuma opção deixa um mês negativo nem piora um que já é.'
    : worse === comparison.options.length ? 'Em todas as opções, algum mês fica negativo ou pior do que já estava.'
    : 'Depende de como e quando.';
  return `${verdict} ${withoutInWords(comparison)}`;
}

/** What the user said, what the app assumed and what is estimated. */
export function purchaseNotes({ comparison, amount, said, estimate }: PurchaseSimulation): { label: string; text: string }[] {
  const plan = comparison.options.find((o) => o.kind === 'installments');
  const times = plan === undefined ? null : `${plan.nInstallments}x de ${shortBrl(plan.installment)}`;
  const interest = said?.rate ? `, com juros de ${formatRate(said.rate)}` : '';
  const last = monthFrom(comparison.from, comparison.until);
  return [
    { label: 'Fato', text: `preço de ${shortBrl(amount)}${said !== null && times !== null ? ` em ${plan?.nInstallments}x${interest}` : ''}, como você disse.` },
    ...(times === null || interest !== '' ? [] : [{
      label: said === null ? 'Exemplo' : 'Atenção', text: `${times} é sem juros. Confirme as parcelas com a loja.`,
    }]),
    ...(comparison.later === 'none' ? [{ label: 'Mais tarde', text: `à vista, essa compra não cabe em nenhum mês até ${last} sem faltar dinheiro.` }] : []),
    {
      label: 'Estimativa',
      text: [
        `pior mês e volta ao azul, ${estimate.hasPace ? 'se você continuar gastando como agora' : 'só com o que já está anotado'}.`, ...missingFromEstimate(estimate),
      ].join(' '),
    },
  ];
}

/** The whole comparison as text: what stays in the conversation after the table is gone. */
export function purchaseText(simulation: PurchaseSimulation): string {
  const rows = purchaseRows(simulation).map(({ how, worst, back }) => {
    const lowest = worst.amount === null ? worst.months : `pior mês ${worst.months}, ${worst.amount}`;
    return `${how}: ${lowest}. Volta ao azul: ${back}.`;
  });
  return [purchaseLead(simulation), ...rows, ...purchaseNotes(simulation).map(({ label, text }) => `${label}: ${text}`)].join('\n');
}
