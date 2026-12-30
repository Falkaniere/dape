import { formatRate, referenceMonthOf, toEpochDays } from '@dape/core';
import type { Cents, CivilDate, InstallmentPlan, MonthPayables, MonthRange, Payable, ReferenceMonth } from '@dape/core';
import type { Bills, GrowingDebt, PayingAccount } from '@/server/use-cases/bills/get-bills';
import { dayAndMonth } from '../day-wording';
import { shortBrl } from '../money';
import { fullMonth, monthFrom } from '../months';

const lower = (month: ReferenceMonth): string => fullMonth(month).toLowerCase();

/** "Fatura Nubank" for a statement, the description for the rest. */
export function payableName({ kind, name }: { kind: Payable['kind']; name: string }): string {
  return kind === 'statement' ? `Fatura ${name}`.trim() : name;
}

const isFromPastMonth = (date: CivilDate, today: CivilDate): boolean => referenceMonthOf(date) < referenceMonthOf(today);

/** The same, with the month when the statement is from one that is over: the current one can be in the same list. */
export function payableTitle(item: Payable, today: CivilDate): string {
  const late = item.kind === 'statement' && item.dueAt !== null && isFromPastMonth(item.dueAt, today);
  return late ? `${payableName(item)} de ${lower(item.referenceMonth)}` : payableName(item);
}

/** How much is still due in the month, or that there is nothing left. */
export function billsHeadline({ referenceMonth, unpaid, unpaidTotal, paid }: MonthPayables, today: CivilDate): string {
  const month = lower(referenceMonth);
  if (unpaid.length === 0) return paid.length > 0 ? `Tudo pago em ${month}` : `Nada a pagar em ${month}`;
  const late = unpaid.some((p) => p.dueAt !== null && p.dueAt < today);
  return late ? `${shortBrl(unpaidTotal)} para pagar em ${month}` : `${shortBrl(unpaidTotal)} ainda vencem em ${month}`;
}

export function billsSubtitle({ referenceMonth, unpaid }: MonthPayables): string {
  const month = lower(referenceMonth);
  return unpaid.length === 0 ? `Nenhuma conta de ${month} em aberto.` : `Contas de ${month} que ainda não foram pagas`;
}

const SOON_DAYS = 3;

function dueNote(dueAt: CivilDate, today: CivilDate): string | null {
  const daysLeft = toEpochDays(dueAt) - toEpochDays(today);
  if (isFromPastMonth(dueAt, today)) return `Venceu em ${dayAndMonth(dueAt)}`;
  if (daysLeft === -1) return 'Venceu ontem';
  if (daysLeft < 0) return `Venceu há ${-daysLeft} dias`;
  if (daysLeft === 0) return 'Vence hoje';
  if (daysLeft === 1) return 'Vence amanhã';
  return daysLeft <= SOON_DAYS ? `Vence em ${daysLeft} dias` : null;
}

/** What is special about an unpaid item; null when the day already says it all. */
export function payableNote({ kind, dueAt, openUntil, thirdParties, alreadyPaid }: Payable, today: CivilDate): string | null {
  if (kind === 'installment') return thirdParties > 0 ? 'Compra de outra pessoa, sai da conta no dia' : 'Parcela que sai da conta no dia';
  const due = dueAt === null ? null : dueNote(dueAt, today);
  const what = openUntil !== null ? `Fatura aberta até ${dayAndMonth(openUntil)}, valor até agora` : (due ?? (kind === 'debt' ? 'Pagamento planejado da dívida' : null));
  const others = thirdParties > 0 ? `${shortBrl(thirdParties)} são de outras pessoas` : null;
  const before = alreadyPaid > 0 ? `Você já pagou ${shortBrl(alreadyPaid)}, falta esse valor` : null;
  return [what, before, others].filter((n) => n !== null).join('. ') || null;
}

/** "3, R$ 4.670" */
const countAndTotal = (count: number, total: Cents): string => `${count}, ${shortBrl(total)}`;

export function paidSummary({ referenceMonth, paid, paidTotal }: MonthPayables): string {
  return `Pagas em ${lower(referenceMonth)}: ${countAndTotal(paid.length, paidTotal)}`;
}
/** The folded line of the month before or after: what is unpaid or, with nothing left, what was paid. */
export function otherMonthSummary(month: MonthPayables, when: 'previous' | 'next'): string {
  const { referenceMonth, unpaid, unpaidTotal } = month;
  if (unpaid.length === 0) return paidSummary(month);
  return `${when === 'next' ? 'A pagar' : 'Sem pagamento anotado'} em ${lower(referenceMonth)}: ${countAndTotal(unpaid.length, unpaidTotal)}`;
}

/** Whether the balance changes: up to the day it was reported, the app takes the payment as already inside. */
export function balanceNote(date: CivilDate, account: PayingAccount | undefined): string | null {
  if (account === undefined || account.balanceDate === null) return null;
  if (date > account.balanceDate) return `Sai do saldo de ${account.name}.`;
  return `O saldo de ${account.name} foi informado em ${dayAndMonth(account.balanceDate)} e fica como está: o app entende que esse pagamento já tinha saído. Se ainda não tinha, atualize o saldo.`;
}

/** Paying less than the statement leaves the rest owed, unless the bank charged only that; more means the app is missing something. Never hidden. */
export function differentAmountNote({ kind, amount }: Payable, paying: Cents | null, settles = false): string | null {
  if (kind !== 'statement' || paying === null || paying === amount) return null;
  if (paying > amount) return `São ${shortBrl((paying - amount) as Cents)} a mais do que o app tem nesta fatura. Confira se falta lançar alguma compra.`;
  const rest = shortBrl((amount - paying) as Cents);
  return settles
    ? `A fatura fica quitada. O app tem ${rest} a mais do que o banco cobrou: confira se algum lançamento está repetido ou errado.`
    : `Ficam ${rest} em aberto, e a projeção conta que ainda vão sair. O banco cobra juros sobre esse valor, e o app não soma esses juros.`;
}

function joinNames(plans: readonly InstallmentPlan[]): string {
  const names = plans.map((p) => p.description);
  if (names.length <= 2) return names.join(' e ');
  return `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`;
}

/** "A partir de junho, você paga R$ 848 a menos por mês" */
export function reliefHeadline({ relief, ranges }: Bills['installments'], today: ReferenceMonth): string {
  const [only] = ranges;
  if (relief === null || only === undefined) return 'Parcelas';
  const month = monthFrom(today, relief.referenceMonth);
  return `A partir de ${month}, você paga ${shortBrl(relief.amount)} a menos por mês`;
}

export function reliefDetail({ relief, byMonth, remainingAmount }: Bills['installments'], today: ReferenceMonth): string {
  const [first] = byMonth;
  if (relief === null || first === undefined) return '';
  const { ending } = relief;
  const [plan] = ending;
  const ends = plan === undefined ? '' : `${joinNames(ending)} ${ending.length === 1 ? 'acaba' : 'acabam'} em ${monthFrom(today, plan.endsAt)}. `;
  const when = first.referenceMonth === today ? 'Neste mês' : `Em ${monthFrom(today, first.referenceMonth)}`;
  return `${ends}${when} as parcelas somam ${shortBrl(first.amount)}; falta pagar ${shortBrl(remainingAmount)}.`;
}

/** "6 de 10 já cobradas" and "Faltam 4, acaba em maio". Charged is not paid: only the user says a statement was paid. */
export function planProgress({ count, remaining, endsAt }: InstallmentPlan, today: ReferenceMonth): { charged: string; left: string } {
  return {
    charged: `${count - remaining} de ${count} já cobradas`,
    left: `${remaining === 1 ? 'Falta' : 'Faltam'} ${remaining}, acaba em ${monthFrom(today, endsAt)}`,
  };
}

/** "Janeiro a maio", or only "Janeiro" */
export function rangeInWords({ from, to }: MonthRange, today: ReferenceMonth): string {
  const start = monthFrom(today, from);
  const name = start.charAt(0).toUpperCase() + start.slice(1);
  return from === to ? name : `${name} a ${monthFrom(today, to)}`;
}

/** What the debt costs and when it ends, always as an estimate. */
export function debtLines({ balanceDate, rate, monthInterest, plannedPayment, endsAt, neverEnds }: GrowingDebt, today: ReferenceMonth): string[] {
  return [
    balanceDate === null ? 'Falta o saldo desta dívida.' : `Saldo informado em ${dayAndMonth(balanceDate)}.`,
    rate === null ? 'Falta a taxa de juros.' : monthInterest === null ? `Juros de ${formatRate(rate)}.` : `Juros de ${formatRate(rate)}: cerca de ${shortBrl(monthInterest)} por mês.`,
    plannedPayment === null ? 'Falta quanto você planeja pagar por mês.'
    : neverEnds ? `Pagando ${shortBrl(plannedPayment)} por mês, a dívida não acaba: os juros comem o pagamento.`
    : endsAt === null ? `Você planeja pagar ${shortBrl(plannedPayment)} por mês.`
    : `Pagando ${shortBrl(plannedPayment)} por mês, acaba em ${monthFrom(today, endsAt)}. É uma estimativa.`,
  ];
}
