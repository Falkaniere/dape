import type { Sql } from 'postgres';
import type { ExpiredDocument, PurgeRepository } from '../ports/purge-repository';

/** Queries the documents of all users as `service_role` (minimal grants: select on documents/batches, update of status and deleted_at). */
export class PurgeRepositorySql implements PurgeRepository {
  constructor(private readonly connection: Sql) {}

  async expired(now: Date): Promise<ExpiredDocument[]> {
    return this.connection.begin(async (sql) => {
      await sql`set local role service_role`;
      const lines = await sql<ExpiredDocument[]>`
        select d.id, d.path from app.documents d
        where d.deleted_at is null
          and (d.delete_at <= ${now.toISOString()}::timestamptz
               or exists (select 1 from app.batches l where l.user_id = d.user_id and l.document_id = d.id
                          and l.decided_at is not null and l.decided_at <= ${now.toISOString()}::timestamptz - interval '24 hours'))
        order by d.created_at`;
      return [...lines];
    }) as Promise<ExpiredDocument[]>;
  }

  async markDeleted(ids: readonly string[], now: Date): Promise<void> {
    if (ids.length === 0) return;
    await this.connection.begin(async (sql) => {
      await sql`set local role service_role`;
      await sql`update app.documents set status = 'deleted', deleted_at = ${now.toISOString()}::timestamptz where id = any(${ids as string[]}::uuid[]) and deleted_at is null`;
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
