import type { Tx } from './db-transaction-executor';

export interface IdempotencyRecord {
  status: number;
  resourceId: string | null;
}

/** Idempotency and auditing, always through the database's `security definer` functions. */
export interface OperationRepository {
  findIdempotency(tx: Tx, key: string): Promise<IdempotencyRecord | null>;
  recordIdempotency(tx: Tx, key: string, route: string, status: number, resourceId: string | null): Promise<void>;
  recordEvent(tx: Tx, action: string, entity: string, entityId: string | null): Promise<void>;
}
