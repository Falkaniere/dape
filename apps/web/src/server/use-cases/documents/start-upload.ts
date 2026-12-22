import { createHash } from 'node:crypto';
import type { UserStorage } from '../../ports/storage';
import type { UserClaims, DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { DocumentsRepository } from '../../ports/documents-repository';
import type { Clock } from '../../ports/clock';
import type { EntitlementRepository } from '../../ports/entitlement-repository';
import { TEMPLATES } from '../../ai/templates';
import { accessRefusal, documentLimitText } from '../billing/messages';
import { processImage } from './process-image';
import { detectType, IMAGE_LIMIT_BYTES, LIMIT_PDF_BYTES } from './file-types';

export interface DependenciesUpload {
  executor: DbTransactionExecutor;
  documents: DocumentsRepository;
  storage: UserStorage;
  clock: Clock;
  ids: () => string;
  billing?: EntitlementRepository | null;
}

export type ResultUpload =
  | { type: 'uploaded'; documentId: string; source: 'photo' | 'pdf' }
  | { type: 'duplicate'; documentId: string }
  | { type: 'blocked'; reason: 'no_access' | 'document_limit'; message: string }
  | { type: 'refused'; reason: 'type_not_allowed' | 'too_large' | 'empty' | 'unreadable_image' };

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/** Refuses before storing, so a user without a free slot does not leave files behind. */
async function planBlock(dep: DependenciesUpload, claims: UserClaims): Promise<Extract<ResultUpload, { type: 'blocked' }> | null> {
  const billing = dep.billing;
  if (!billing) return null;
  const entitlement = await dep.executor.withUserDbTransaction(claims, (tx) => billing.current(tx));
  if (entitlement.access === 'read_only') return { type: 'blocked', reason: 'no_access', message: TEMPLATES[accessRefusal(entitlement)] };
  if (entitlement.documentsUsed >= entitlement.documentsLimit) return { type: 'blocked', reason: 'document_limit', message: documentLimitText(entitlement) };
  return null;
}

/**
 * Validates (magic bytes and size), computes the sha256 of the received file and, if it already exists, stops BEFORE any AI.
 * Images are re-encoded (no metadata). Bucket path: `{user_id}/{document_id}`, with the owner coming from the session.
 */
export async function startUpload(dep: DependenciesUpload, claims: UserClaims, token: string, bytes: Uint8Array): Promise<ResultUpload> {
  if (bytes.length === 0) return { type: 'refused', reason: 'empty' };
  const type = detectType(bytes);
  if (type === null) return { type: 'refused', reason: 'type_not_allowed' };
  if (bytes.length > (type.type === 'pdf' ? LIMIT_PDF_BYTES : IMAGE_LIMIT_BYTES)) return { type: 'refused', reason: 'too_large' };

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const existing = await dep.executor.withUserDbTransaction(claims, (tx) => dep.documents.findByHash(tx, sha256));
  // Sent but never read (the reading failed or the page was closed): it is stored already, so go on to the reading.
  if (existing?.status === 'uploaded') return { type: 'uploaded', documentId: existing.id, source: type.type === 'pdf' ? 'pdf' : 'photo' };
  if (existing) return { type: 'duplicate', documentId: existing.id };
  const blocked = await planBlock(dep, claims);
  if (blocked) return blocked;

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
    return { type: 'duplicate', documentId: winner?.id ?? documentId };
  }
  return { type: 'uploaded', documentId, source: type.type === 'pdf' ? 'pdf' : 'photo' };
}
