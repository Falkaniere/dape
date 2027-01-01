import { createHash } from 'node:crypto';
import type { UserStorage } from '../../ports/storage';
import type { UserClaims, DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { DocumentsRepository } from '../../ports/documents-repository';
import type { BatchReopenRepository, DocumentSource } from '../../ports/batches-repository';
import type { Clock } from '../../ports/clock';
import { processImage } from './process-image';
import { detectType, isOldSpreadsheet, limitOf, sourceOf } from './file-types';

export interface DependenciesUpload {
  executor: DbTransactionExecutor;
  documents: DocumentsRepository;
  storage: UserStorage;
  batches: Pick<BatchReopenRepository, 'reopenableId' | 'recordedId'>;
  clock: Clock;
  ids: () => string;
}

export type ResultUpload =
  | { type: 'uploaded'; documentId: string; source: DocumentSource }
  | { type: 'duplicate'; documentId: string; batchId: string | null; recordedBatchId: string | null }
  | { type: 'refused'; reason: 'type_not_allowed' | 'old_spreadsheet' | 'too_large' | 'empty' | 'unreadable_image' };

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Validates (magic bytes and size), computes the sha256 of the received file and, if it already exists, stops BEFORE any AI.
 * Images are re-encoded (no metadata). Bucket path: `{user_id}/{document_id}`, with the owner coming from the session.
 */
export async function startUpload(dep: DependenciesUpload, claims: UserClaims, token: string, bytes: Uint8Array): Promise<ResultUpload> {
  if (bytes.length === 0) return { type: 'refused', reason: 'empty' };
  const type = detectType(bytes);
  if (type === null) return { type: 'refused', reason: isOldSpreadsheet(bytes) ? 'old_spreadsheet' : 'type_not_allowed' };
  if (bytes.length > limitOf(type)) return { type: 'refused', reason: 'too_large' };

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const existing = await dep.executor.withUserDbTransaction(claims, (tx) => dep.documents.findByHash(tx, sha256));
  // Sent but never read (the reading failed or the page was closed): it is stored already, so go on to the reading.
  if (existing?.status === 'uploaded') return { type: 'uploaded', documentId: existing.id, source: sourceOf(type.mime) };
  if (existing) {
    return dep.executor.withUserDbTransaction(claims, async (tx) => ({
      type: 'duplicate' as const, documentId: existing.id,
      batchId: await dep.batches.reopenableId(tx, existing.id), recordedBatchId: await dep.batches.recordedId(tx, existing.id),
    }));
  }

  let content: Uint8Array = bytes;
  let mime: string = type.mime;
  if (type.type === 'image') {
    try {
      content = await processImage(bytes);
      mime = 'image/jpeg';
    } catch {
      return { type: 'refused', reason: 'unreadable_image' };
    }
  }

  const documentId = dep.ids();
  const path = `${claims.sub}/${documentId}`;
  await dep.storage.send(token, path, content, mime);
  const inserted = await dep.executor.withUserDbTransaction(
    claims,
    (tx) => dep.documents.insert(tx, { id: documentId, path, mime, bytes: content.length, sha256, deleteAt: new Date(dep.clock.now().getTime() + SEVEN_DAYS_MS) }),
    { write: true },
  );
  if (!inserted) {
    const winner = await dep.executor.withUserDbTransaction(claims, (tx) => dep.documents.findByHash(tx, sha256));
    return { type: 'duplicate', documentId: winner?.id ?? documentId, batchId: null, recordedBatchId: null };
  }
  return { type: 'uploaded', documentId, source: sourceOf(type.mime) };
}
