import type { Tx } from './executor-transactional';

export interface RecordIdempotency {
  status: number;
  resourceId: string | null;
}

/** Idempotency and auditing, always through the database's `security definer` functions. */
export interface RepositoryOperation {
  findIdempotency(tx: Tx, key: string): Promise<RecordIdempotency | null>;
  recordIdempotency(tx: Tx, key: string, route: string, status: number, resourceId: string | null): Promise<void>;
  recordEvent(tx: Tx, action: string, entity: string, entityId: string | null): Promise<void>;
}
