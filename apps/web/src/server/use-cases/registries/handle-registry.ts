import type { RequestCredentials } from '../request-get-user';
import { requestGetUser } from '../request-get-user';
import type { ExecutorTransactional, Tx } from '../../ports/executor-transactional';
import type { RepositoryOperation } from '../../ports/repository-operation';
import type { VerifierSession } from '../../ports/verifier-session';
import { validateRegistry } from '../../validation/registries';
import type { InputRegistry } from '../../validation/registries';
import { archive } from './archive';
import { createCard } from './create-card';
import { createCommitment } from './create-commitment';
import { createAccount } from './create-account';
import { createDebt } from './create-debt';
import { createIncome } from './create-income';
import { NotFound } from './dependencies';
import type { RegistryDependencies } from './dependencies';
import { informBalance } from './inform-balance';

export interface GateDependencies extends RegistryDependencies {
  executor: ExecutorTransactional;
  verifier: VerifierSession;
  operation: RepositoryOperation;
}

export interface ResponseHttp {
  status: number;
  body: unknown;
}

async function run(dep: RegistryDependencies, tx: Tx, e: InputRegistry): Promise<string> {
  switch (e.type) {
    case 'accounts': return createAccount(dep, tx, e);
    case 'cards': return createCard(dep, tx, e);
    case 'commitments': return createCommitment(dep, tx, e);
    case 'debts': return createDebt(dep, tx, e);
    case 'incomes': return createIncome(dep, tx, e);
    case 'balances': return informBalance(dep, tx, e);
    case 'archive': return archive(dep, tx, e);
  }
}

/**
 * Registry gate: session → validation (friendly 422) → user transaction with lock →
 * idempotency (same key = same id, a single row) → write → audit event.
 */
export async function handleRegistry(
  dep: GateDependencies,
  req: { type: string; body: unknown; credentials: RequestCredentials; headerKey: string | null },
): Promise<ResponseHttp> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };

  const body =
    req.headerKey !== null && typeof req.body === 'object' && req.body !== null && !('idempotency_key' in req.body)
      ? { ...req.body, idempotency_key: req.headerKey }
      : req.body;
  const validated = validateRegistry(req.type, body, dep.clock.today());
  if (!validated.ok) return { status: 422, body: { error: validated.error } };
  const input = validated.value;

  try {
    return await dep.executor.withUserTransaction(
      claims,
      async (tx) => {
        const previous = await dep.operation.findIdempotency(tx, input.idempotencyKey);
        if (previous !== null) return { status: previous.status, body: { id: previous.resourceId, repeated: true } };
        const id = await run(dep, tx, input);
        const route = `/api/registries/${input.type}`;
        await dep.operation.recordIdempotency(tx, input.idempotencyKey, route, 201, id);
        await dep.operation.recordEvent(tx, input.type === 'archive' ? 'archive' : 'create', input.type === 'archive' ? input.target : input.type, id);
        return { status: 201, body: { id } };
      },
      { write: true },
    );
  } catch (error) {
    if (error instanceof NotFound) return { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
    throw error;
  }
}
