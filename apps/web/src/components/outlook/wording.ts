import type { Cents, OutflowParts, OutlookMarks, ReferenceMonth } from '@dape/core';
import type { CeilingScenario, CompleteOutlook, OutlookEstimate } from '@/server/use-cases/get-outlook';
import { shortBrl } from '../money';
import { fullMonth } from '../months';

/** "fevereiro" or, in another year than the first month shown, "fevereiro de 2028" */
export function monthFrom(first: ReferenceMonth, month: ReferenceMonth): string {
  const name = fullMonth(month).toLowerCase();
  return month.slice(0, 4) === first.slice(0, 4) ? name : `${name} de ${month.slice(0, 4)}`;
}

/** When it runs out and when it is back. */
export function outlookHeadline({ steps, marks: { runsOut, recovers } }: Pick<CompleteOutlook, 'steps' | 'marks'>): string {
  const first = steps[0]?.referenceMonth ?? runsOut?.referenceMonth;
  if (runsOut === null || first === undefined) return `O dinheiro não acaba nos próximos ${steps.length} meses`;
  const start = `O dinheiro acaba em ${monthFrom(first, runsOut.referenceMonth)}`;
  return recovers === null ? `${start} e não volta ao azul em ${steps.length} meses` : `${start} e volta ao azul em ${monthFrom(first, recovers.referenceMonth)}`;
}

/** What the numbers are, always as an estimate, and what is not in them. */
export function basisInWords({ steps, estimate }: Pick<CompleteOutlook, 'steps' | 'estimate'>): string {
  const [first, last] = [steps[0]?.referenceMonth, steps.at(-1)?.referenceMonth];
  const sameYear = first?.slice(0, 4) === last?.slice(0, 4);
  const period = first === undefined || last === undefined ? '' : sameYear ? ` de ${first.slice(0, 4)}` : ` até ${monthFrom(first, last)}`;
  const balance = `Saldo na conta no fim de cada mês${period}`;
  return hasPace(estimate) ? `${balance}, se você continuar gastando como agora. É uma estimativa.` : `${balance}. É uma estimativa.`;
}

const hasPace = ({ cycles, outsideCard }: OutlookEstimate): boolean => cycles > 0 || outsideCard;

/** What the estimate leaves out: without history, the future looks better than it is. */
export function missingFromEstimate({ cardsWithoutPace, ...estimate }: OutlookEstimate): string | null {
  if (!hasPace({ cardsWithoutPace, ...estimate })) return 'Faltam aqui os gastos do dia a dia: o app ainda não tem um mês completo seu para estimar. O saldo real deve ficar menor.';
  if (cardsWithoutPace.length === 0) return null;
  return `Faltam aqui os próximos gastos de ${cardsWithoutPace.join(' e ')}: ainda não há uma fatura completa para estimar.`;
}

/** "Se parar no teto nesta fatura: volta ao azul em junho" */
export function scenarioInWords({ balances, marks: { runsOut, recovers }, aboveCeiling, oneStatement }: CeilingScenario): string {
  const where = oneStatement ? 'nesta fatura' : 'nestas faturas';
  const what = aboveCeiling ? `Se não gastar mais nada ${where}` : `Se parar no teto ${where}`;
  const first = balances[0]?.referenceMonth;
  if (runsOut === null || first === undefined) return `${what}: o dinheiro não acaba`;
  return recovers === null ? `${what}: ainda não volta ao azul em ${balances.length} meses` : `${what}: volta ao azul em ${monthFrom(first, recovers.referenceMonth)}`;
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
  estimate: boolean;
}

const LINES: [keyof OutflowParts, string, boolean][] = [
  ['settled', 'Já saiu antes do saldo que você informou', false],
  ['bills', 'Contas fixas', false],
  ['installments', 'Parcelas', false],
  ['cardSpending', 'Gastos do cartão já feitos', false],
  ['thirdParties', 'Compras de terceiros no cartão', false],
  ['debtPayments', 'Pagamento de dívidas', false],
  ['other', 'Outras saídas', false],
  ['cardEstimate', 'Outros gastos do cartão, no ritmo atual', true],
  ['accountEstimate', 'Gastos fora do cartão, no ritmo atual', true],
];

/** What makes up the month's outflows. The lines add up to the total. */
export function outflowLines(parts: OutflowParts): OutflowLine[] {
  return LINES.filter(([part]) => parts[part] !== 0).map(([part, label, estimate]) => ({ label, amount: parts[part], estimate }));
}
