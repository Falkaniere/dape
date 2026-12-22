import type { Tx } from '../../ports/db-transaction-executor';
import type { StoredDocument, NewDocument, DocumentsRepository } from '../../ports/documents-repository';
import { sqlOf } from './with-user-db-transaction';

export class DocumentsRepositorySql implements DocumentsRepository {
  async get(tx: Tx, id: string): Promise<StoredDocument | null> {
    const [d] = await sqlOf(tx)<StoredDocument[]>`select id, path, mime, status from app.documents where id = ${id} and deleted_at is null`;
    return d ?? null;
  }

  async markProcessed(tx: Tx, id: string): Promise<void> {
    await sqlOf(tx)`update app.documents set status = 'processed' where id = ${id} and status = 'uploaded'`;
  }

  async findByHash(tx: Tx, sha256: string): Promise<{ id: string; status: string } | null> {
    const [d] = await sqlOf(tx)<{ id: string; status: string }[]>`select id, status::text as status from app.documents where sha256 = ${sha256} limit 1`;
    return d ?? null;
  }

  async insert(tx: Tx, d: NewDocument): Promise<boolean> {
    const lines = await sqlOf(tx)`
      insert into app.documents (id, path, mime, bytes, sha256, delete_at)
      values (${d.id}, ${d.path}, ${d.mime}, ${d.bytes}, ${d.sha256}, ${d.deleteAt.toISOString()}::timestamptz)
      on conflict (user_id, sha256) do nothing returning id`;
    return lines.length > 0;
  }
}
