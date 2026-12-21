import type { Tx } from '../../ports/executor-transactional';
import type { DocumentSaved, NewDocument, RepositoryDocuments } from '../../ports/repository-documents';
import { sqlOf } from './with-user-transaction';

export class RepositoryDocumentsSql implements RepositoryDocuments {
  async get(tx: Tx, id: string): Promise<DocumentSaved | null> {
    const [d] = await sqlOf(tx)<DocumentSaved[]>`select id, path, mime, status from app.documents where id = ${id} and erased_at is null`;
    return d ?? null;
  }

  async markProcessed(tx: Tx, id: string): Promise<void> {
    await sqlOf(tx)`update app.documents set status = 'processed' where id = ${id} and status = 'sent'`;
  }

  async findByHash(tx: Tx, sha256: string): Promise<{ id: string } | null> {
    const [d] = await sqlOf(tx)<{ id: string }[]>`select id from app.documents where sha256 = ${sha256} limit 1`;
    return d ?? null;
  }

  async insert(tx: Tx, d: NewDocument): Promise<boolean> {
    const lines = await sqlOf(tx)`
      insert into app.documents (id, path, mime, bytes, sha256, erase_at)
      values (${d.id}, ${d.path}, ${d.mime}, ${d.bytes}, ${d.sha256}, ${d.eraseAt.toISOString()}::timestamptz)
      on conflict (user_id, sha256) do nothing returning id`;
    return lines.length > 0;
  }
}
