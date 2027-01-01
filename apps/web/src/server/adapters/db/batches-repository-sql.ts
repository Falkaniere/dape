import type { Tx } from '../../ports/db-transaction-executor';
import type { CivilDate } from '@dape/core';
import type { BatchDetails, BatchProposal, BatchReopenRepository, BatchesRepository, DocumentSource } from '../../ports/batches-repository';
import { toCents, toCentsOrNull } from './converters';
import { sqlOf } from './with-user-db-transaction';

export class BatchesRepositorySql implements BatchesRepository, BatchReopenRepository {
  async create(tx: Tx, b: BatchDetails & { id: string; documentId: string }): Promise<void> {
    await sqlOf(tx)`insert into app.batches (id, document_id, source, document_total_cents, carried_cents, warnings)
      values (${b.id}, ${b.documentId}, ${b.source}, ${b.documentTotal}, ${b.carried}, ${b.warnings})`;
  }

  async details(tx: Tx, batchId: string): Promise<BatchDetails | null> {
    const [b] = await sqlOf(tx)<{ source: DocumentSource; total: string | null; carried: string; warnings: string[] }[]>`
      select source, document_total_cents::text as total, carried_cents::text as carried, warnings from app.batches where id = ${batchId}`;
    return b ? { source: b.source, documentTotal: toCentsOrNull(b.total === null ? null : BigInt(b.total)), carried: toCents(BigInt(b.carried)), warnings: b.warnings } : null;
  }

  async batchProposals(tx: Tx, batchId: string): Promise<BatchProposal[] | null> {
    const sql = sqlOf(tx);
    const [batch] = await sql`select id from app.batches where id = ${batchId}`;
    if (!batch) return null;
    const lines = await sql<{ id: string; status: BatchProposal['status']; fields: string[]; suspicion: boolean; similarId: string | null; description: string | null; date: CivilDate | null; data: unknown }[]>`
      select p.id, p.status::text as status, p.missing_fields as fields, p.suspected_duplicate_of is not null as suspicion, p.data, t.id as "similarId", t.description, t.date::text as date
      from app.proposals p left join app.transactions t on t.id = p.suspected_duplicate_of
      where p.batch_id = ${batchId} order by p.created_at, p.id`;
    return lines.map((l) => ({ id: l.id, status: l.status, missingFields: l.fields, hasDuplicateSuspicion: l.suspicion, similar: l.date === null || l.similarId === null ? null : { id: l.similarId, description: l.description ?? '', date: l.date }, data: l.data }));
  }

  async pendingId(tx: Tx): Promise<string | null> {
    return (await this.pendingStatementIds(tx)).at(-1) ?? null;
  }

  async pendingStatementIds(tx: Tx): Promise<string[]> {
    const batches = await sqlOf(tx)<{ id: string }[]>`
      select b.id from app.batches b where b.decided_at is null
        and exists (select 1 from app.proposals p where p.batch_id = b.id and p.status = 'pending' and p.expires_at > now()
          and p.data ->> 'statementMonth' is not null)
      order by b.created_at, b.id`;
    return batches.map((b) => b.id);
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

  async recordedId(tx: Tx, documentId: string): Promise<string | null> {
    const [batch] = await sqlOf(tx)<{ id: string }[]>`
      select b.id from app.batches b where b.document_id = ${documentId}
        and exists (select 1 from app.proposals p where p.batch_id = b.id and p.status = 'confirmed' and p.data ->> 'statementMonth' is not null)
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
