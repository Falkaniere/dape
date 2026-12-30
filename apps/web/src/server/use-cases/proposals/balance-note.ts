import { anchorDate, civilDate, formatBrDate } from '@dape/core';
import type { CivilDate, Snapshot } from '@dape/core';
import type { ProposalData } from '../../validation/transaction-input';

const ALREADY = { expense: 'esse gasto já tinha saído', income: 'essa entrada já tinha caído' } as const;

/** Why the balance stays the same: what is dated up to the day of the reported balance is taken as already inside it. Null when it moves. */
export function balanceNote(d: Pick<ProposalData, 'type' | 'date' | 'paymentMethodId' | 'paymentMethodType' | 'installments'>, s: Snapshot, today: CivilDate): string | null {
  if ((d.type !== 'expense' && d.type !== 'income') || d.paymentMethodType !== 'account' || d.paymentMethodId === null || d.date === null || d.installments > 1) return null;
  const reportedAt = anchorDate(s, d.paymentMethodId, today);
  if (reportedAt === null || civilDate(d.date) > reportedAt) return null;
  const name = s.accounts.find((a) => a.id === d.paymentMethodId)?.name ?? '';
  return `O saldo de ${name} foi informado em ${formatBrDate(reportedAt)} e fica como está: o app entende que ${ALREADY[d.type]}. Se ainda não tinha, informe o saldo de novo em Seu dinheiro.`;
}
