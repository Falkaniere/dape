import type { Cents, CivilDate } from '@dape/core';
import type { MonthEnd } from '@/server/use-cases/get-money';
import { dayAndMonth } from '../day-wording';
import { shortBrl } from '../money';
import { fullMonth } from '../months';

const MOST_NAMES = 3;

/** `accounts`: how many are part of the balance. */
export function headline(balance: Cents | null, accounts: number): string {
  if (accounts === 0) return 'Adicione a conta que você usa no dia a dia';
  if (balance === null) return 'Falta informar o seu saldo';
  return `${shortBrl(balance)} ${accounts === 1 ? 'na conta' : 'nas contas'} hoje`;
}

function before(after: string[] | null): string {
  if (after === null) return 'Com o que ainda entra e sai, ';
  if (after.length > MOST_NAMES) return `Depois dos ${after.length} pagamentos que faltam, `;
  const last = after.at(-1);
  if (last === undefined) return '';
  return `Depois de pagar ${after.length === 1 ? last : `${after.slice(0, -1).join(', ')} e ${last}`}, `;
}

/** "Depois de pagar Luz e Internet, janeiro termina com R$ 815." */
export function monthEndInWords({ referenceMonth, balance, after }: MonthEnd): string {
  const start = before(after);
  const month = fullMonth(referenceMonth);
  return `${start}${start === '' ? month : month.toLowerCase()} termina ${balance < 0 ? 'em' : 'com'} ${shortBrl(balance)}.`;
}

export function updatedInWords(date: CivilDate | null, today: CivilDate): string {
  if (date === null) return 'Sem saldo informado';
  if (date === today) return 'Atualizado hoje por você';
  const year = date.slice(0, 4);
  return `Atualizado por você em ${dayAndMonth(date)}${year === today.slice(0, 4) ? '' : ` de ${year}`}`;
}

/** What a month end already takes and has not happened yet. */
export function estimateInWords(estimate: Cents): string {
  return `Estimativa: já desconta ${shortBrl(estimate)} que você ainda deve gastar, pelo ritmo dos últimos meses.`;
}
