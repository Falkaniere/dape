import { createHash } from 'node:crypto';
import type { UserStorage } from '../../ports/storage';
import type { ClaimsUser, ExecutorTransactional } from '../../ports/executor-transactional';
import type { RepositoryDocuments } from '../../ports/repository-documents';
import type { Clock } from '../../ports/clock';
import { processImage } from './process-image';
import { detectType, IMAGE_BYTES_LIMIT, PDF_BYTES_LIMIT } from './file-types';

export interface UploadDependencies {
  executor: ExecutorTransactional;
  documents: RepositoryDocuments;
  storage: UserStorage;
  clock: Clock;
  ids: () => string;
}

export type UploadResult =
  | { type: 'sent'; documentId: string; source: 'photo' | 'pdf' }
  | { type: 'duplicate'; documentId: string }
  | { type: 'refused'; reason: 'type_not_allowed' | 'large_others' | 'empty' | 'image_illegible' };

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Validates (magic bytes and size), computes the received file's sha256 and, if it already exists, stops BEFORE any AI.
 * Images are re-encoded (no metadata). Path in the bucket: `{user_id}/{document_id}`, with the owner coming from the session.
 */
export async function startUpload(dep: UploadDependencies, claims: ClaimsUser, token: string, bytes: Uint8Array): Promise<UploadResult> {
  if (bytes.length === 0) return { type: 'refused', reason: 'empty' };
  const type = detectType(bytes);
  if (type === null) return { type: 'refused', reason: 'type_not_allowed' };
  if (bytes.length > (type.type === 'pdf' ? PDF_BYTES_LIMIT : IMAGE_BYTES_LIMIT)) return { type: 'refused', reason: 'large_others' };

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const existing = await dep.executor.withUserTransaction(claims, (tx) => dep.documents.findByHash(tx, sha256));
  if (existing) return { type: 'duplicate', documentId: existing.id };

  let content: Uint8Array = bytes;
  let mime: string = type.mime;
  if (type.type === 'image') {
    try {
      content = await processImage(bytes);
      mime = 'image/jpeg';
    } catch {
      return { type: 'refused', reason: 'image_illegible' };
    }
  }

  const documentId = dep.ids();
  const path = `${claims.sub}/${documentId}`;
  await dep.storage.send(token, path, content, mime);
  const inserted = await dep.executor.withUserTransaction(
    claims,
    (tx) => dep.documents.insert(tx, { id: documentId, path, mime, bytes: content.length, sha256, eraseAt: new Date(dep.clock.now().getTime() + SEVEN_DAYS_MS) }),
    { write: true },
  );
  if (!inserted) {
    const winner = await dep.executor.withUserTransaction(claims, (tx) => dep.documents.findByHash(tx, sha256));
    return { type: 'duplicate', documentId: winner?.id ?? documentId };
  }
  return { type: 'sent', documentId, source: type.type === 'pdf' ? 'pdf' : 'photo' };
}
