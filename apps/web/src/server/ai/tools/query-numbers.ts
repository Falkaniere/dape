import { cents, parseDateText, referenceMonthOf } from '@dape/core';
import type { CivilDate, ReferenceMonth, Snapshot } from '@dape/core';
import { billsHeadline, debtLines, otherMonthSummary, paidSummary, payableName, reliefDetail, reliefHeadline } from '@/components/bills/wording';
import { dayAndMonth } from '@/components/day-wording';
import { shortBrl } from '@/components/money';
import { fullMonth, monthFrom } from '@/components/months';
import { MISSING_LABEL, basisInWords, missingFromEstimate, outflowLines, outlookHeadline, scenarioInWords } from '@/components/outlook/wording';
import { ceilingEstimateInWords, withoutPaceInWords } from '@/components/now/wording';
import { estimateInWords } from '@/components/money-screen/wording';
import { headline, periodInWords } from '@/components/spending/wording';
import type { CategoryCeiling, CategoryCeilingsRepository } from '../../ports/category-ceilings-repository';
import type { Clock } from '../../ports/clock';
import type { Tx } from '../../ports/db-transaction-executor';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import { getBills } from '../../use-cases/bills/get-bills';
import { getNow } from '../../use-cases/get-now';
import type { NowMonthEnd } from '../../use-cases/get-now';
import { getOutlook } from '../../use-cases/get-outlook';
import type { Outlook } from '../../use-cases/get-outlook';
import { habitsText } from '@/components/spending/habits-wording';
import { getHabits } from '../../use-cases/spending/get-habits';
import { getSpending } from '../../use-cases/spending/get-spending';
import { inputError, queryNumbersSchema, resultOk } from './definitions';
import type { ToolResult } from './definitions';

export interface NumbersDependencies {
  snapshot: ReaderSnapshot;
  ceilings: Pick<CategoryCeilingsRepository, 'load'>;
  clock: Clock;
}

const error = (content: string): ToolResult => ({ error: true, content });
const missingText = (what: readonly string[]): string => `Falta informar no app para calcular: ${what.join('; ')}.`;

const ISO_MONTH = /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/;
const MONTH_YEAR = /^(0?[1-9]|1[0-2])\/(\d{4})$/;

/** Accepts "2027-02", "2027-02-15", "02/2027" or a date the core understands (e.g. "15/02/2027"). */
function parseReferenceMonth(text: string | null, today: CivilDate): ReferenceMonth | null {
  if (text === null) return null;
  const t = text.trim();
  const iso = ISO_MONTH.exec(t);
  if (iso) return `${iso[1]}-${iso[2]}` as ReferenceMonth;
  const yearMonth = MONTH_YEAR.exec(t);
  if (yearMonth) return `${yearMonth[2]}-${(yearMonth[1] as string).padStart(2, '0')}` as ReferenceMonth;
  const date = parseDateText(t, today, 'future');
  return date.ok ? referenceMonthOf(date.value) : null;
}

function monthEndText({ referenceMonth, endBalance, estimate }: NowMonthEnd): string {
  return [
    `${fullMonth(referenceMonth).toLowerCase()} termina ${endBalance < 0 ? 'em' : 'com'} ${shortBrl(endBalance)}.`,
    ...(estimate > 0 ? [estimateInWords(estimate)] : []),
  ].join(' ');
}

/** The Agora screen: how much still fits, until when, and what the pace does. */
function leftToSpend(s: Snapshot, today: CivilDate): string {
  const { balance, highlight } = getNow(s, today);
  const balanceText = balance === null ? [] : [`Saldo hoje: ${shortBrl(balance)}.`];
  if (highlight.type === 'incomplete') return missingText(highlight.questions);
  if (highlight.type === 'month_end') return [monthEndText(highlight), ...balanceText].join(' ');
  if (highlight.type === 'missing') {
    return [missingText(highlight.missing.map((m) => MISSING_LABEL[m])), ...(highlight.monthEnd === null ? [] : [`Sem cartão, ${monthEndText(highlight.monthEnd)}`]), ...balanceText].join(' ');
  }
  const { left, ceiling, current, perDay, daysToClose, referenceMonth, statements, pace, dueDateShortfall, monthShortfall } = highlight;
  const month = monthFrom(referenceMonthOf(today), referenceMonth);
  return [
    left >= 0 ? `Ainda cabem ${shortBrl(left)} no que vence no cartão em ${month}.` : `O cartão passou ${shortBrl(cents(-left))} do teto de ${month}.`,
    ceiling < 0 ? `Mesmo sem ela, ${month} já terminaria em ${shortBrl(ceiling)}. A fatura já soma ${shortBrl(current)}.`
      : `O teto é ${shortBrl(ceiling)} (o máximo que a fatura pode ter sem faltar dinheiro) e já são ${shortBrl(current)}.`,
    ceilingEstimateInWords(highlight),
    left > 0 ? `Dá ${shortBrl(perDay)} por dia até fechar, em ${daysToClose} ${daysToClose === 1 ? 'dia' : 'dias'}.` : null,
    ...statements.map((f) => `Fatura ${f.cardName}: fecha em ${dayAndMonth(f.closesAt)} e vence em ${dayAndMonth(f.dueAt)}.`),
    pace === null || pace.monthEnd >= 0 ? null : `Estimativa: no ritmo atual, a fatura passa ${shortBrl(cents(-pace.monthEnd))} do teto e ${month} termina em ${shortBrl(pace.monthEnd)}.`,
    pace === null || pace.monthEnd >= 0 ? null : withoutPaceInWords(highlight),
    dueDateShortfall === 0 ? null : `No dia do vencimento podem faltar ${shortBrl(dueDateShortfall)}, porque parte da renda de ${month} entra depois.`,
    monthShortfall === null ? null : `Antes disso vai faltar dinheiro: ${monthEndText(monthShortfall)}`,
    ...balanceText,
  ].filter((x) => x !== null).join(' ');
}

/** The Projeção screen: when it runs out, the lowest point and the way back. */
function outlookText(outlook: Outlook): string {
  if (outlook.type === 'incomplete') return missingText([...outlook.missing.map((m) => MISSING_LABEL[m]), ...outlook.questions]);
  const { steps, marks: { lowest }, atCeiling, estimate } = outlook;
  const first = steps[0]?.referenceMonth;
  return [
    `${outlookHeadline(outlook)}.`,
    lowest === null || first === undefined ? null : `O fundo do poço é ${monthFrom(first, lowest.referenceMonth)}, com ${shortBrl(lowest.endBalance)}.`,
    atCeiling === null ? null : `${scenarioInWords(atCeiling)}.`,
    basisInWords(outlook), ...missingFromEstimate(estimate),
  ].filter((x) => x !== null).join(' ');
}

function monthText(outlook: Outlook, month: ReferenceMonth): ToolResult {
  if (outlook.type === 'incomplete') return resultOk(outlookText(outlook));
  const step = outlook.steps.find((x) => x.referenceMonth === month);
  const first = outlook.steps[0];
  if (!step || !first) return error('Esse mês está fora do período calculado, que é de 12 meses a partir de agora.');
  const lines = outflowLines(step.parts).map((l) => `${l.label}: ${shortBrl(l.amount)} (${l.basis}).`);
  const name = monthFrom(first.referenceMonth, month);
  return resultOk(`Em ${name} entram ${shortBrl(step.inflows)}, saem ${shortBrl(step.outflows)} e o saldo no fim do mês é ${shortBrl(step.endBalance)}, uma estimativa. O que sai: ${lines.join(' ')} ${missingFromEstimate(outlook.estimate).join(' ')}`.trim());
}

/** The Gastos screen. Whose purchase it is stays out: the nickname is of no use to the answer. */
function spendingText(s: Snapshot, ceilings: readonly CategoryCeiling[], today: CivilDate): string {
  const spending = getSpending(s, ceilings, today);
  const { categories, totals, outsideCard } = spending;
  return [
    `${periodInWords(spending)}. ${headline(spending)}.`,
    ...categories.filter((c) => c.spent !== 0 || c.ceiling !== null).map(({ label, spent, ceiling, left }) => {
      if (ceiling === null || left === null) return `${label}: ${shortBrl(spent)}.`;
      return `${label}: ${shortBrl(spent)} de um teto de ${shortBrl(ceiling)}, ${left < 0 ? `${shortBrl(cents(-left))} acima` : `sobram ${shortBrl(left)}`}.`;
    }),
    `Seus gastos somam ${shortBrl(totals.spending)}.`,
    totals.installments === 0 ? null : `Parcelas, fora das categorias: ${shortBrl(totals.installments)}.`,
    totals.thirdParties === 0 ? null : `Compras de outras pessoas, que não são gasto seu: ${shortBrl(totals.thirdParties)}.`,
    outsideCard === null ? null : `Fora do cartão, em ${fullMonth(spending.month).toLowerCase()}: ${shortBrl(outsideCard.spending)}.`,
  ].filter((x) => x !== null).join(' ');
}

/** The Contas screen: what is due, the installments and the debts. */
function billsText(s: Snapshot, today: CivilDate): string {
  const { previous, current, next, installments, debts } = getBills(s, today);
  const month = referenceMonthOf(today);
  return [
    `${billsHeadline(current, today)}.`,
    ...current.unpaid.map((p) => `${payableName(p)}${p.dueAt === null ? '' : `, ${dayAndMonth(p.dueAt)}`}: ${shortBrl(p.amount)}.`),
    current.paid.length === 0 ? null : `${paidSummary(current)}.`,
    previous.unpaid.length === 0 ? null : `${otherMonthSummary(previous, 'previous')}.`,
    next.unpaid.length === 0 ? null : `${otherMonthSummary(next, 'next')}.`,
    installments.relief === null ? null : `${reliefHeadline(installments, month)}. ${reliefDetail(installments, month)}`,
    ...debts.map((d) => `Dívida ${d.name}${d.balance === null ? '' : `: ${shortBrl(d.balance)}`}. ${debtLines(d, month).join(' ')}`),
  ].filter((x) => x !== null).join(' ');
}

/** Reads the same use cases as the screens and returns their sentences. Nothing is written and nothing is recalculated here. */
export async function queryNumbers(dep: NumbersDependencies, tx: Tx, rawInput: unknown): Promise<ToolResult> {
  const input = queryNumbersSchema.safeParse(rawInput);
  if (!input.success) return inputError('query_numbers');
  const today = dep.clock.today();
  const { snapshot } = await dep.snapshot.load(tx);
  switch (input.data.question) {
    case 'left_to_spend':
      return resultOk(leftToSpend(snapshot, today));
    case 'outlook':
      return resultOk(outlookText(getOutlook(snapshot, today)));
    case 'month': {
      const month = parseReferenceMonth(input.data.reference_month_text, today);
      if (month === null) return error('Preciso do mês. Pergunte ao usuário e chame de novo com reference_month_text, como 03/2027.');
      return monthText(getOutlook(snapshot, today), month);
    }
    case 'spending':
      return resultOk(spendingText(snapshot, await dep.ceilings.load(tx), today));
    case 'habits':
      return resultOk(habitsText(getHabits(snapshot, today)));
    case 'bills':
      return resultOk(billsText(snapshot, today));
  }
}
