import type { Tx } from '../../ports/db-transaction-executor';
import type { BatchProposal, BatchReopenRepository, BatchesRepository } from '../../ports/batches-repository';
import { sqlOf } from './with-user-db-transaction';

export class BatchesRepositorySql implements BatchesRepository, BatchReopenRepository {
  async create(tx: Tx, l: { id: string; documentId: string; source: 'photo' | 'pdf' }): Promise<void> {
    await sqlOf(tx)`insert into app.batches (id, document_id, source) values (${l.id}, ${l.documentId}, ${l.source})`;
  }

  async batchProposals(tx: Tx, batchId: string): Promise<BatchProposal[] | null> {
    const sql = sqlOf(tx);
    const [batch] = await sql`select id from app.batches where id = ${batchId}`;
    if (!batch) return null;
    const lines = await sql<{ id: string; status: BatchProposal['status']; fields: string[]; suspicion: boolean; data: unknown }[]>`
      select id, status::text as status, missing_fields as fields, suspected_duplicate_of is not null as suspicion, data
      from app.proposals where batch_id = ${batchId} order by created_at, id`;
    return lines.map((l) => ({ id: l.id, status: l.status, missingFields: l.fields, hasDuplicateSuspicion: l.suspicion, data: l.data }));
  }

  async pendingId(tx: Tx): Promise<string | null> {
    const [batch] = await sqlOf(tx)<{ id: string }[]>`
      select b.id from app.batches b where b.decided_at is null
        and exists (select 1 from app.proposals p where p.batch_id = b.id and p.status = 'pending' and p.expires_at > now()
          and p.data ->> 'statementMonth' is not null)
      order by b.created_at desc limit 1`;
    return batch?.id ?? null;
  }

  async updateProposal(tx: Tx, id: string, data: unknown, missingFields: readonly string[], suspectedDuplicateOf: string | null): Promise<void> {
    const sql = sqlOf(tx);
    await sql`update app.proposals set data = ${JSON.stringify(data)}::text::jsonb, missing_fields = ${missingFields as string[]},
      suspected_duplicate_of = ${suspectedDuplicateOf}
      where id = ${id} and status = 'pending'`;
  }

  async reopenableId(tx: Tx, documentId: string): Promise<string | null> {
    const [batch] = await sqlOf(tx)<{ id: string }[]>`
      select b.id from app.batches b where b.document_id = ${documentId}
        and exists (select 1 from app.proposals p where p.batch_id = b.id and p.status in ('pending', 'discarded') and p.expires_at > now())
        and not exists (select 1 from app.proposals p where p.batch_id = b.id and p.status = 'confirmed')
      order by b.created_at desc limit 1`;
    return batch?.id ?? null;
  }

  async reopen(tx: Tx, batchId: string): Promise<boolean> {
    const sql = sqlOf(tx);
    const [batch] = await sql<{ documentId: string }[]>`select document_id as "documentId" from app.batches where id = ${batchId}`;
    if (!batch || (await this.reopenableId(tx, batch.documentId)) !== batchId) return false;
    await sql`update app.proposals set status = 'pending' where batch_id = ${batchId} and status = 'discarded' and expires_at > now()`;
    await sql`update app.batches set decided_at = null where id = ${batchId}`;
    return true;
  }

  async discard(tx: Tx, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await sqlOf(tx)`update app.proposals set status = 'discarded' where id = any(${ids as string[]}::uuid[]) and status = 'pending'`;
  }

  async decide(tx: Tx, batchId: string, when: Date, deleteAt: Date): Promise<void> {
    const sql = sqlOf(tx);
    const [q, a] = [when.toISOString(), deleteAt.toISOString()];
    await sql`update app.batches set decided_at = ${q}::timestamptz where id = ${batchId} and decided_at is null`;
    await sql`update app.documents set delete_at = ${a}::timestamptz where id = (select document_id from app.batches where id = ${batchId}) and delete_at > ${a}::timestamptz`;
  }
}
