import type { RequestCredentials } from '../get-request-user';
import { getRequestUser } from '../get-request-user';
import type { DbTransactionExecutor, Tx } from '../../ports/db-transaction-executor';
import type { OperationRepository } from '../../ports/operation-repository';
import type { SessionVerifier } from '../../ports/session-verifier';
import { validateRegistry } from '../../validation/registry';
import type { RegistryInput } from '../../validation/registry';
import { archive } from './archive';
import { createCard } from './create-card';
import { createBill } from './create-bill';
import { createAccount } from './create-account';
import { createDebt } from './create-debt';
import { createIncome } from './create-income';
import { NotFound } from './dependencies';
import type { RegistryDependencies } from './dependencies';
import { reportBalance } from './report-balance';

export interface HandlerDependencies extends RegistryDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  operation: OperationRepository;
}

export interface ResponseHttp {
  status: number;
  body: unknown;
}

async function execute(dep: RegistryDependencies, tx: Tx, e: RegistryInput): Promise<string> {
  switch (e.type) {
    case 'accounts': return createAccount(dep, tx, e);
    case 'cards': return createCard(dep, tx, e);
    case 'bills': return createBill(dep, tx, e);
    case 'debts': return createDebt(dep, tx, e);
    case 'incomes': return createIncome(dep, tx, e);
    case 'balances': return reportBalance(dep, tx, e);
    case 'archive': return archive(dep, tx, e);
  }
}

/**
 * Registry handler: session → validation (friendly 422) → user transaction with lock →
 * idempotency (same key = same id, a single row) → write → audit event.
 */
export async function handleRegistry(
  dep: HandlerDependencies,
  req: { type: string; body: unknown; credentials: RequestCredentials; headerKey: string | null },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };

  const body =
    req.headerKey !== null && typeof req.body === 'object' && req.body !== null && !('idempotency_key' in req.body)
      ? { ...req.body, idempotency_key: req.headerKey }
      : req.body;
  const validated = validateRegistry(req.type, body, dep.clock.today());
  if (!validated.ok) return { status: 422, body: { error: validated.error } };
  const input = validated.value;

  try {
    return await dep.executor.withUserDbTransaction(
      claims,
      async (tx) => {
        const previous = await dep.operation.findIdempotency(tx, input.idempotencyKey);
        if (previous !== null) return { status: previous.status, body: { id: previous.resourceId, repeated: true } };
        const id = await execute(dep, tx, input);
        const route = `/api/registry/${input.type}`;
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
