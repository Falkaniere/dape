import { z } from 'zod';
import { requestGetUser } from '../request-get-user';
import type { RequestCredentials } from '../request-get-user';
import type { ResponseHttp } from '../registries/handle-registry';
import type { ExecutorTransactional } from '../../ports/executor-transactional';
import type { RepositoryOperation } from '../../ports/repository-operation';
import type { RepositoryUsageAi } from '../../ports/repository-usage-ai';
import type { VerifierSession } from '../../ports/verifier-session';
import { TERMS_VERSION } from './usage-control';

export interface ConsentDependencies {
  executor: ExecutorTransactional;
  verifier: VerifierSession;
  usage: RepositoryUsageAi;
  operation: RepositoryOperation;
}

const schema = z.strictObject({ version: z.string() });

/** POST accepts the current terms; DELETE withdraws the acceptance. Without a current acceptance, chat refuses (T41). */
export async function handleConsent(
  dep: ConsentDependencies,
  req: { method: 'POST' | 'DELETE'; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  if (req.method === 'DELETE') {
    await dep.executor.withUserTransaction(claims, async (tx) => {
      await dep.usage.revokeConsent(tx);
      await dep.operation.recordEvent(tx, 'revoke', 'consent', null);
    }, { write: true });
    return { status: 200, body: { ok: true } };
  }
  const p = schema.safeParse(req.body);
  if (!p.success || p.data.version !== TERMS_VERSION) {
    return { status: 422, body: { error: { field: 'version', message: 'Esse termo mudou. Recarregue a página e leia de novo.' } } };
  }
  await dep.executor.withUserTransaction(claims, async (tx) => {
    if (await dep.usage.consentCurrent(tx, TERMS_VERSION)) return;
    await dep.usage.acceptConsent(tx, TERMS_VERSION);
    await dep.operation.recordEvent(tx, 'accept', 'consent', null);
  }, { write: true });
  return { status: 200, body: { ok: true, version: TERMS_VERSION } };
}
