import type { Tx } from '../../ports/executor-transactional';
import type { RecordIdempotency, RepositoryOperation } from '../../ports/repository-operation';
import { sqlOf } from './with-user-transaction';

/** Idempotency and auditing via `security definer` functions (authenticated only reads these tables). */
export class RepositoryOperationSql implements RepositoryOperation {
  async findIdempotency(tx: Tx, key: string): Promise<RecordIdempotency | null> {
    const [line] = await sqlOf(tx)<{ status_http: number; resource_id: string | null }[]>`
      select status_http, resource_id from app.idempotency where key = ${key}`;
    return line ? { status: line.status_http, resourceId: line.resource_id } : null;
  }

  async recordIdempotency(tx: Tx, key: string, route: string, status: number, resourceId: string | null): Promise<void> {
    await sqlOf(tx)`select * from app.record_idempotency(${key}::uuid, ${route}, ${status}, ${resourceId}::uuid)`;
  }

  async recordEvent(tx: Tx, action: string, entity: string, entityId: string | null): Promise<void> {
    await sqlOf(tx)`select app.record_event(${action}, ${entity}, ${entityId}::uuid)`;
  }
}
