import type { Tx } from './executor-transactional';

export interface NewDocument {
  id: string;
  path: string;
  mime: string;
  bytes: number;
  sha256: string;
  eraseAt: Date;
}

export interface DocumentSaved {
  id: string;
  path: string;
  mime: string;
  status: string;
}

export interface RepositoryDocuments {
  get(tx: Tx, id: string): Promise<DocumentSaved | null>;
  markProcessed(tx: Tx, id: string): Promise<void>;
  /** The user's own document with this hash (RLS limits it to the owner). */
  findByHash(tx: Tx, sha256: string): Promise<{ id: string } | null>;
  /** `false` if another upload of the same file won the race (unique user_id + sha256). */
  insert(tx: Tx, document: NewDocument): Promise<boolean>;
}
