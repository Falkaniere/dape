import { requestGetUser, requestExtractToken } from '../request-get-user';
import type { RequestCredentials } from '../request-get-user';
import type { ResponseHttp } from '../registries/handle-registry';
import type { VerifierSession } from '../../ports/verifier-session';
import { startUpload } from './start-upload';
import type { UploadDependencies } from './start-upload';

export interface UploadGateDependencies {
  upload: UploadDependencies;
  verifier: VerifierSession;
}

const Messages = {
  type_not_allowed: 'Esse tipo de arquivo não é aceito. Envie uma foto (JPEG, PNG ou WebP) ou um PDF.',
  large_others: 'O arquivo é grande demais. O limite é 10 MB para fotos e 20 MB para PDFs.',
  empty: 'O arquivo veio vazio.',
  image_illegible: 'Não consegui abrir essa imagem. Tente tirar a foto de novo.',
} as const;

/** POST /api/documents (body: the file's bytes already read by the route). */
export async function handleUpload(
  dep: UploadGateDependencies,
  req: { bytes: Uint8Array; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  const token = requestExtractToken(req.credentials);
  if (claims === null || token === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  const r = await startUpload(dep.upload, claims, token, req.bytes);
  switch (r.type) {
    case 'sent': return { status: 201, body: { document_id: r.documentId, source: r.source } };
    case 'duplicate': return { status: 200, body: { duplicate: true, document_id: r.documentId, message: 'Este arquivo já foi enviado.' } };
    case 'refused': return { status: r.reason === 'large_others' ? 413 : 422, body: { error: { field: 'file', message: Messages[r.reason] } } };
  }
}
