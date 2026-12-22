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
