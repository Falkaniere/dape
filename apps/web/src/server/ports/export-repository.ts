import type { Tx } from './db-transaction-executor';

export type ExportedLine = Record<string, unknown>;

export interface TransactionCsvRow {
  id: string;
  type: string;
  date: string;
  description: string;
  category: string | null;
  amount_cents: number;
  total_amount_cents: number;
  installments: number;
  source: string;
  undone_at: string | null;
}

/** Reads EVERYTHING that belongs to the transaction's user (RLS is the filter): basis of the export. */
export interface ExportRepository {
  /** Tables of schema `app` with an owner, discovered from the catalog (none is forgotten as the schema grows). */
  userTables(tx: Tx): Promise<string[]>;
  lines(tx: Tx, table: string): Promise<ExportedLine[]>;
  transactionsForCsv(tx: Tx): Promise<TransactionCsvRow[]>;
}
