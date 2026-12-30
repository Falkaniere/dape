import type { Cents, ReferenceMonth, CivilDate } from '@dape/core';
import type { Tx } from './db-transaction-executor';

export interface NewTransaction {
  id: string;
  type: string;
  amount: Cents;
  totalAmount: Cents;
  date: CivilDate;
  description: string;
  category: string | null;
  accountId: string | null;
  cardId: string | null;
  destinationAccountId: string | null;
  statementId: string | null;
  debtId: string | null;
  billId: string | null;
  incomeId: string | null;
  /** Someone else's debt that this income pays back. */
  receivableId: string | null;
  referenceMonth: ReferenceMonth | null;
  reversedId: string | null;
  installments: number;
  interestPpm: number | null;
  source: string;
  proposalId: string;
  documentId: string | null;
  duplicateOfId: string | null;
}

export interface NewInstallment {
  id: string;
  transactionId: string;
  number: number;
  total: number;
  amount: Cents;
  statementId: string | null;
  dueAt: CivilDate | null;
  referenceMonth: ReferenceMonth;
}

export interface NewStatement {
  id: string;
  cardId: string;
  referenceMonth: ReferenceMonth;
  closesAt: CivilDate;
  dueAt: CivilDate;
}

export type ResultUndo = 'undone' | 'already_undone' | 'not_found';

export interface TransactionsRepository {
  /** Inserts the transaction and ALL its installments in the same call (the sum is checked at commit). */
  insert(tx: Tx, transaction: NewTransaction, installments: NewInstallment[], newStatements: NewStatement[]): Promise<void>;
  /** Only of an expense that was not undone; false when there is none. Amount and date never change in place. */
  changeCategory(tx: Tx, id: string, category: string): Promise<boolean>;
  undo(tx: Tx, id: string, when: Date): Promise<ResultUndo>;
  /** What the bank charged in a statement, when the user says it is not what the app calculates; null when unknown. */
  setReportedTotal(tx: Tx, statementId: string, total: Cents | null): Promise<void>;
  /** The same as null in the statement this transaction pays, if it pays one. */
  forgetReportedTotalOf(tx: Tx, transactionId: string): Promise<void>;
  findOrCreateCounterpart(tx: Tx, nickname: string, newId: string): Promise<string>;
  insertReceivable(tx: Tx, a: { id: string; counterpartId: string; transactionId: string; amount: Cents | null }): Promise<void>;
}
