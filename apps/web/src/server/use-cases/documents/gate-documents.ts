import { z } from 'zod';
import { requestGetUser, requestExtractToken } from '../request-get-user';
import type { RequestCredentials } from '../request-get-user';
import type { ResponseHttp } from '../registries/handle-registry';
import type { VerifierSession } from '../../ports/verifier-session';
import { decideBatch } from './decide-batch';
import type { DecisionDependencies } from './decide-batch';
import { processDocument } from './process-document';
import type { ProcessingDependencies } from './process-document';

export interface DocumentsGateDependencies {
  verifier: VerifierSession;
  processing: ProcessingDependencies;
  decision: DecisionDependencies;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WITHOUT_SESSION: ResponseHttp = { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
const NOT_FOUND: ResponseHttp = { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
const processBody = z.strictObject({ method_id: z.string().nullable() });
const decideBody = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('all') }),
  z.strictObject({ mode: z.literal('discard') }),
  z.strictObject({ mode: z.literal('selected'), ids: z.array(z.string().regex(UUID)).max(500) }),
]);

/** POST /api/documents/:id/process. An AI failure is 200 with `type: failure` (the screen opens the manual form). */
export async function handleProcessing(
  dep: DocumentsGateDependencies,
  req: { documentId: string; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  const token = requestExtractToken(req.credentials);
  if (claims === null || token === null) return WITHOUT_SESSION;
  if (!UUID.test(req.documentId)) return NOT_FOUND;
  const body = processBody.safeParse(req.body ?? { method_id: null });
  if (!body.success) return { status: 422, body: { error: { field: 'method_id', message: 'Escolha a conta ou o cartão do documento.' } } };
  const r = await processDocument(dep.processing, claims, token, { documentId: req.documentId, methodId: body.data.method_id });
  return r.type === 'not_found' ? NOT_FOUND : { status: 200, body: r };
}

/** POST /api/lotes/:id/decidir. */
export async function batchHandleDecision(
  dep: DocumentsGateDependencies,
  req: { batchId: string; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  if (!UUID.test(req.batchId)) return NOT_FOUND;
  const body = decideBody.safeParse(req.body);
  if (!body.success) return { status: 422, body: { error: { field: 'mode', message: 'Escolha confirmar todas, confirmar selecionadas ou descartar.' } } };
  const r = await decideBatch(dep.decision, claims, req.batchId, body.data);
  return r.type === 'not_found' ? NOT_FOUND : { status: 200, body: r };
}
