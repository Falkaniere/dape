import { z } from 'zod';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import type { DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { OperationRepository } from '../../ports/operation-repository';
import type { AiUsageRepository } from '../../ports/ai-usage-repository';
import type { SessionVerifier } from '../../ports/session-verifier';
import { TERMS_VERSION } from './usage-control';

export interface ConsentDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  usage: AiUsageRepository;
  operation: OperationRepository;
}

const schema = z.strictObject({ version: z.string() });

/** POST accepts the current terms; DELETE withdraws the acceptance. Without a current acceptance chat refuses (T41). */
export async function handleConsent(
  dep: ConsentDependencies,
  req: { method: 'POST' | 'DELETE'; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  if (req.method === 'DELETE') {
    await dep.executor.withUserDbTransaction(claims, async (tx) => {
      await dep.usage.revokeConsent(tx);
      await dep.operation.recordEvent(tx, 'revoke', 'consent', null);
    }, { write: true });
    return { status: 200, body: { ok: true } };
  }
  const p = schema.safeParse(req.body);
  if (!p.success || p.data.version !== TERMS_VERSION) {
    return { status: 422, body: { error: { field: 'version', message: 'Esse termo mudou. Recarregue a página e leia de novo.' } } };
  }
  await dep.executor.withUserDbTransaction(claims, async (tx) => {
    if (await dep.usage.currentConsent(tx, TERMS_VERSION)) return;
    await dep.usage.acceptConsent(tx, TERMS_VERSION);
    await dep.operation.recordEvent(tx, 'accept', 'consent', null);
  }, { write: true });
  return { status: 200, body: { ok: true, version: TERMS_VERSION } };
}
