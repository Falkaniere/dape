import { addMonths, nationalBankHolidays, purchaseStatement } from '@dape/core';
import type { Cents, CivilDate, ReferenceMonth, Snapshot } from '@dape/core';
import type { ProposalData } from '../../validation/transaction-input';

interface Purchase {
  date: CivilDate;
  card: Snapshot['cards'][number];
  statements: Snapshot['statements'];
  /** Month of the statement the line was read from, when it came from one. */
  statementMonth: ReferenceMonth | null;
  documentInstallment: { number: number } | null;
}

/** How many installments are still to be charged, counting the one printed on the statement. */
export function installmentsLeft({ number, total }: { number: number; total: number }): number {
  return total - number + 1;
}

/**
 * Month of the statement that carries the printed installment (or the purchase itself). The statement it was read
 * from says it; otherwise the purchase date and the card days decide, counting forward to the printed installment.
 */
export function currentStatementMonth({ date, card, statements, statementMonth, documentInstallment }: Purchase): ReferenceMonth {
  if (statementMonth !== null) return statementMonth;
  const first = purchaseStatement(date, card, statements.filter((f) => f.cardId === card.id), nationalBankHolidays).referenceMonth;
  return addMonths(first, (documentInstallment?.number ?? 1) - 1);
}

/** Duplicates of a statement installment are compared by the value of one installment, not of what is left. */
export function duplicateAmount(d: ProposalData): Cents {
  const total = (d.totalAmount ?? d.amount) as number;
  const perInstallment = d.documentInstallment !== null && d.installments > 1 ? total / installmentsLeft(d.documentInstallment) : total;
  return perInstallment as Cents;
}

/**
 * How many installments of a statement plan to record. When a newer statement was recorded first, its plan already goes
 * from a later installment to the end: only the ones before it are missing. The same plan has the same card, number of
 * installments and amount, and charges that later installment exactly as many months later.
 */
export function installmentsToRecord(d: ProposalData, month: ReferenceMonth, s: Pick<Snapshot, 'transactions' | 'installments'>): number {
  const plan = d.documentInstallment;
  if (plan === null || d.installments <= 1) return d.installments;
  const ofCard = new Set(s.transactions.filter((t) => t.cardId === d.paymentMethodId && t.type === 'expense').map((t) => t.id));
  const firstOf = new Map<string, Snapshot['installments'][number]>();
  for (const i of s.installments) {
    if (!ofCard.has(i.transactionId) || i.total !== plan.total) continue;
    const known = firstOf.get(i.transactionId);
    if (known === undefined || i.number < known.number) firstOf.set(i.transactionId, i);
  }
  const amount = duplicateAmount(d);
  const later = [...firstOf.values()].filter((i) => i.number > plan.number && i.amount === amount && i.referenceMonth === addMonths(month, i.number - plan.number));
  return Math.min(installmentsLeft(plan), ...later.map((i) => i.number - plan.number));
}
