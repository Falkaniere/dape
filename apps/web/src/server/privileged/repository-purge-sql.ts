import type { Sql } from 'postgres';
import type { DocumentOverdue, RepositoryPurge } from '../ports/repository-purge';

/** Queries all users' documents as `service_role` (minimal grants: select on documents/batches, update of status and erased_at). */
export class RepositoryPurgeSql implements RepositoryPurge {
  constructor(private readonly connection: Sql) {}

  async overdue(now: Date): Promise<DocumentOverdue[]> {
    return this.connection.begin(async (sql) => {
      await sql`set local role service_role`;
      const lines = await sql<DocumentOverdue[]>`
        select d.id, d.path from app.documents d
        where d.erased_at is null
          and (d.erase_at <= ${now.toISOString()}::timestamptz
               or exists (select 1 from app.batches l where l.user_id = d.user_id and l.document_id = d.id
                          and l.decided_at is not null and l.decided_at <= ${now.toISOString()}::timestamptz - interval '24 hours'))
        order by d.created_at`;
      return [...lines];
    }) as Promise<DocumentOverdue[]>;
  }

  async markErased(ids: readonly string[], now: Date): Promise<void> {
    if (ids.length === 0) return;
    await this.connection.begin(async (sql) => {
      await sql`set local role service_role`;
      await sql`update app.documents set status = 'erased', erased_at = ${now.toISOString()}::timestamptz where id = any(${ids as string[]}::uuid[]) and erased_at is null`;
    });
  }

  async purgeRecords(): Promise<Record<string, number>> {
    return this.connection.begin(async (sql) => {
      await sql`set local role service_role`;
      const [r] = await sql<{ r: Record<string, number> }[]>`select app.purge_expired() as r`;
      return r?.r ?? {};
    }) as Promise<Record<string, number>>;
  }
}
