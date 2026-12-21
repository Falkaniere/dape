import type { Cents, Period, DateCivil } from '@dape/core';
import type { Tx } from './executor-transactional';

export interface NewEntry {
  id: string;
  type: string;
  value: Cents;
  valueTotal: Cents;
  date: DateCivil;
  description: string;
  category: string | null;
  accountId: string | null;
  cardId: string | null;
  accountDestinationId: string | null;
  invoiceId: string | null;
  debtId: string | null;
  commitmentId: string | null;
  incomeId: string | null;
  period: Period | null;
  reversesId: string | null;
  installments: number;
  interestPpm: number | null;
  source: string;
  proposalId: string;
  documentId: string | null;
  idDuplicate: string | null;
}

export interface NewInstallment {
  id: string;
  entryId: string;
  number: number;
  total: number;
  value: Cents;
  invoiceId: string | null;
  dueAt: DateCivil | null;
  period: Period;
}

export interface NewInvoice {
  id: string;
  cardId: string;
  period: Period;
  closesAt: DateCivil;
  dueAt: DateCivil;
}

export type ResultUndo = 'undone' | 'already_undone' | 'not_found';

export interface RepositoryEntries {
  /** Inserts the entry and ALL its installments in the same call (the sum is checked at commit). */
  insert(tx: Tx, entry: NewEntry, installments: NewInstallment[], invoicesNew: NewInvoice[]): Promise<void>;
  undo(tx: Tx, id: string, when: Date): Promise<ResultUndo>;
  findOrCreateCounterparty(tx: Tx, nickname: string, idNew: string): Promise<string>;
  insertReceivable(tx: Tx, a: { id: string; counterpartyId: string; entryId: string; value: Cents | null }): Promise<void>;
}
