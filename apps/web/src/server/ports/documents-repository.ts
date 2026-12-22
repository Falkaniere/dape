import type { Tx } from './db-transaction-executor';

export interface NewDocument {
  id: string;
  path: string;
  mime: string;
  bytes: number;
  sha256: string;
  deleteAt: Date;
}

export interface StoredDocument {
  id: string;
  path: string;
  mime: string;
  status: string;
}

export interface DocumentsRepository {
  get(tx: Tx, id: string): Promise<StoredDocument | null>;
  markProcessed(tx: Tx, id: string): Promise<void>;
  /** The user's own document with this hash (RLS limits it to the owner). */
  findByHash(tx: Tx, sha256: string): Promise<{ id: string; status: string } | null>;
  /** `false` if another upload of the same file won the race (unique user_id + sha256). */
  insert(tx: Tx, document: NewDocument): Promise<boolean>;
}
