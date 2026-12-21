import type { Tx } from './executor-transactional';

export type LineExported = Record<string, unknown>;

export interface EntryLineForCsv {
  id: string;
  type: string;
  date: string;
  description: string;
  category: string | null;
  value_cents: number;
  value_total_cents: number;
  installments: number;
  source: string;
  undone_at: string | null;
}

/** Reads EVERYTHING that belongs to the transaction's user (RLS is the filter): basis of the export. */
export interface RepositoryExport {
  /** Schema `app` tables with an owner, discovered in the catalog (none is forgotten when the schema grows). */
  userTables(tx: Tx): Promise<string[]>;
  lines(tx: Tx, tableName: string): Promise<LineExported[]>;
  entriesForCsv(tx: Tx): Promise<EntryLineForCsv[]>;
}
