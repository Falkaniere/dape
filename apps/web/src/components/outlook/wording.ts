import type { BalanceTurns, Cents, MissingData, OutflowParts, OutlookMarks, ReferenceMonth } from '@dape/core';
import type { CeilingScenario, CompleteOutlook, OutlookEstimate } from '@/server/use-cases/get-outlook';
import { shortBrl } from '../money';
import { monthFrom } from '../months';

/** What is missing to calculate, by what the user has to inform. */
export const MISSING_LABEL: Record<MissingData, string> = {
  card: 'O seu cartão', card_account: 'A conta que paga a fatura do seu cartão', income: 'Quanto você recebe e em que dia', balance: 'O saldo de hoje das suas contas',
};

/** ", volta em março e fica negativo de novo em dezembro": what happens after the balance goes below zero. */
function comeback(first: ReferenceMonth, months: number, { recovers, runsOutAgain }: BalanceTurns): string {
  if (recovers === null) return ` e não volta ao azul em ${months} meses`;
  const back = `volta ao azul em ${monthFrom(first, recovers)}`;
  return runsOutAgain === null ? ` e ${back}` : `, ${back} e fica negativo de novo em ${monthFrom(first, runsOutAgain)}`;
}

/** When it runs out and when it is back. */
export function outlookHeadline({ steps, turns, estimate }: Pick<CompleteOutlook, 'steps' | 'turns' | 'estimate'>): string {
  const [step] = steps;
  if (!step) return '';
  const first = step.referenceMonth;
  if (turns.alreadyNegative) return `O saldo já está negativo${comeback(first, steps.length, turns)}`;
  if (turns.runsOut !== null) return `O dinheiro acaba em ${monthFrom(first, turns.runsOut)}${comeback(first, steps.length, turns)}`;
  return estimate.hasPace ? `O dinheiro não acaba nos próximos ${steps.length} meses` : `Só com o que já está anotado, o dinheiro não acaba em ${steps.length} meses`;
}

/** What the numbers are, always as an estimate, and what is not in them. */
export function basisInWords({ steps, estimate }: Pick<CompleteOutlook, 'steps' | 'estimate'>): string {
  const [first, last] = [steps[0]?.referenceMonth, steps.at(-1)?.referenceMonth];
  const sameYear = first?.slice(0, 4) === last?.slice(0, 4);
  const period = first === undefined || last === undefined ? '' : sameYear ? ` de ${first.slice(0, 4)}` : ` até ${monthFrom(first, last)}`;
  const balance = `Saldo na conta no fim de cada mês${period}`;
  return estimate.hasPace ? `${balance}, se você continuar gastando como agora. É uma estimativa.` : `${balance}. É uma estimativa.`;
}

/** What the estimate leaves out: without history, the future looks better than it is. */
export function missingFromEstimate({ hasPace, cardsWithoutPace, cardsOutsideBalance }: OutlookEstimate): string[] {
  const names = (cards: readonly string[]): string => cards.join(' e ');
  return [
    !hasPace ? 'Faltam aqui os gastos do dia a dia: o app ainda não tem um mês completo seu para estimar. O saldo real deve ficar menor.'
    : cardsWithoutPace.length > 0 ? `Faltam aqui os próximos gastos de ${names(cardsWithoutPace)}: ainda não há uma fatura completa para estimar.` : null,
    cardsOutsideBalance.length > 0 ? `A fatura de ${names(cardsOutsideBalance)} é paga por uma conta fora do saldo do dia a dia, por isso não entra aqui.` : null,
  ].filter((n) => n !== null);
}

/** "Se não passar do teto nesta fatura: volta ao azul em junho" */
export function scenarioInWords({ balances, turns, aboveCeiling, oneStatement, cardName }: CeilingScenario): string {
  const where = !oneStatement ? 'nestas faturas' : cardName === null ? 'nesta fatura' : `na fatura de ${cardName}`;
  const what = aboveCeiling ? `Se não gastar mais nada ${where}` : `Se não passar do teto ${where}`;
  const [step] = balances;
  if (!step) return what;
  if (!turns.alreadyNegative && turns.runsOut === null) return `${what}: o dinheiro não acaba`;
  return `${what}: ${comeback(step.referenceMonth, balances.length, turns).replace(/^( e|,) /, '')}`;
}

/** What is special about a month, in words; null when nothing is. */
export function markOf(month: ReferenceMonth, { runsOut, lowest, recovers }: OutlookMarks): string | null {
  const names = [
    runsOut?.referenceMonth === month ? 'acaba' : null, lowest?.referenceMonth === month ? 'fundo do poço' : null, recovers?.referenceMonth === month ? 'volta ao azul' : null,
  ].filter((n) => n !== null);
  return names.length === 0 ? null : names.join(' e ');
}

/** "8.488" or "8.488,50", with the sign: the header already says the currency. */
export function plainAmount(amount: Cents): string {
  return shortBrl(amount).replace(/R\$\s*/, '');
}

export interface OutflowLine {
  label: string;
  amount: Cents;
  /** Known, only planned, or estimated from the pace. */
  basis: 'fato' | 'planejado' | 'estimativa';
}

const LINES: [keyof OutflowParts, string, OutflowLine['basis']][] = [
  ['settled', 'Já saiu antes do saldo que você informou', 'fato'],
  ['bills', 'Contas fixas', 'fato'],
  ['installments', 'Parcelas', 'fato'],
  ['cardSpending', 'Gastos do cartão já feitos', 'fato'],
  ['thirdParties', 'Compras de terceiros no cartão', 'fato'],
  ['debtPayments', 'Pagamento de dívidas', 'planejado'],
  ['other', 'Outras saídas', 'fato'],
  ['cardEstimate', 'Outros gastos do cartão, no ritmo atual', 'estimativa'],
  ['accountEstimate', 'Gastos fora do cartão, no ritmo atual', 'estimativa'],
];

/** What makes up the month's outflows. The lines add up to the total. */
export function outflowLines(parts: OutflowParts): OutflowLine[] {
  return LINES.filter(([part]) => parts[part] !== 0).map(([part, label, basis]) => ({ label, amount: parts[part], basis }));
}
