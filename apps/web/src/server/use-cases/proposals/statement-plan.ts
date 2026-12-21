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

/**
 * Month of the first installment. A statement line says which installment falls on it, so the first one is counted
 * back from there; otherwise the purchase date and the card days decide.
 */
export function firstStatementMonth({ date, card, statements, statementMonth, documentInstallment }: Purchase): ReferenceMonth {
  if (statementMonth !== null) return addMonths(statementMonth, 1 - (documentInstallment?.number ?? 1));
  return purchaseStatement(date, card, statements.filter((f) => f.cardId === card.id), nationalBankHolidays).referenceMonth;
}

/** Duplicates of a statement installment are compared by the value of one installment, not of the whole purchase. */
export function duplicateAmount(d: ProposalData): Cents {
  const total = (d.totalAmount ?? d.amount) as number;
  const perInstallment = d.documentInstallment !== null && d.installments > 1 ? total / d.installments : total;
  return perInstallment as Cents;
}
