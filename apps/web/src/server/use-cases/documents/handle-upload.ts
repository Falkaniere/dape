import { getRequestUser, extractTokenRequest } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import type { SessionVerifier } from '../../ports/session-verifier';
import { startUpload } from './start-upload';
import type { DependenciesUpload } from './start-upload';

export interface HandlerDependenciesUpload {
  upload: DependenciesUpload;
  verifier: SessionVerifier;
}

const MESSAGES = {
  type_not_allowed: 'Esse tipo de arquivo não é aceito. Envie uma foto (JPEG, PNG ou WebP) ou um PDF.',
  too_large: 'O arquivo é grande demais. O limite é 10 MB para fotos e 20 MB para PDFs.',
  empty: 'O arquivo veio vazio.',
  unreadable_image: 'Não consegui abrir essa imagem. Tente tirar a foto de novo.',
} as const;

/** POST /api/documents (body: the file bytes already read by the route). */
export async function handleUpload(
  dep: HandlerDependenciesUpload,
  req: { bytes: Uint8Array; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  const token = extractTokenRequest(req.credentials);
  if (claims === null || token === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  const r = await startUpload(dep.upload, claims, token, req.bytes);
  switch (r.type) {
    case 'uploaded': return { status: 201, body: { document_id: r.documentId, source: r.source } };
    case 'duplicate': return { status: 200, body: { duplicate: true, document_id: r.documentId, message: 'Este arquivo já foi enviado.' } };
    case 'blocked': return { status: r.reason === 'no_access' ? 403 : 429, body: { error: { field: 'plan', message: r.message } } };
    case 'refused': return { status: r.reason === 'too_large' ? 413 : 422, body: { error: { field: 'file', message: MESSAGES[r.reason] } } };
  }
}
