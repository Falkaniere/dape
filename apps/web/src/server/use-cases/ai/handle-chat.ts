import { z } from 'zod';
import { requestGetUser } from '../request-get-user';
import type { RequestCredentials } from '../request-get-user';
import type { ResponseHttp } from '../registries/handle-registry';
import { chat } from '../../ai/orchestrator';
import type { ChatDependencies } from '../../ai/orchestrator';
import type { ClaimsUser } from '../../ports/executor-transactional';
import type { RateLimit } from '../../ports/rate-limit';
import type { VerifierSession } from '../../ports/verifier-session';

export interface ChatGateDependencies {
  chat: ChatDependencies;
  verifier: VerifierSession;
  limit: RateLimit;
}

export const MESSAGE_SIZE_MAX = 2000;
const schema = z.strictObject({ text: z.string().trim().min(1).max(MESSAGE_SIZE_MAX) });

export type ChatInput =
  | { ok: true; claims: ClaimsUser; text: string }
  | { ok: false; response: ResponseHttp };

/** Verified session and validated body. Separate from execution so the route can answer 401/422 before opening the flow. */
export async function chatValidateInput(
  dep: Pick<ChatGateDependencies, 'verifier' | 'limit'>,
  req: { body: unknown; credentials: RequestCredentials },
): Promise<ChatInput> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return { ok: false, response: { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } } };
  const body = schema.safeParse(req.body);
  if (!body.success) {
    return { ok: false, response: { status: 422, body: { error: { field: 'text', message: 'Escreva uma mensagem de até 2.000 caracteres.' } } } };
  }
  if (!(await dep.limit.allow(claims))) {
    return { ok: false, response: { status: 429, body: { error: { field: 'limit', message: 'Calma: são no máximo 10 mensagens por minuto. Tente de novo daqui a pouco.' } } } };
  }
  return { ok: true, claims, text: body.data.text };
}

/** POST /api/chat. An AI failure is NOT an HTTP error: it is a 200 response with the manual form. */
export async function handleChat(
  dep: ChatGateDependencies,
  req: { body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const input = await chatValidateInput(dep, req);
  if (!input.ok) return input.response;
  return { status: 200, body: await chat(dep.chat, input.claims, input.text) };
}
