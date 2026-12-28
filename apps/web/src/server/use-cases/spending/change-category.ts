import { z } from 'zod';
import { resolveCategory } from '@/categories';
import type { DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { OperationRepository } from '../../ports/operation-repository';
import type { SessionVerifier } from '../../ports/session-verifier';
import type { TransactionsRepository } from '../../ports/transactions-repository';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import { INVALID_CATEGORY, invalidBody } from './invalid-body';

export interface ChangeCategoryDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  transactions: Pick<TransactionsRepository, 'changeCategory'>;
  operation: Pick<OperationRepository, 'recordEvent'>;
}

const NOT_FOUND: ResponseHttp = { status: 404, body: { error: { field: 'id', message: 'Não encontrei esse lançamento. Recarregue a tela.' } } };
const schema = z.strictObject({ category: z.string() });

/** POST /api/transactions/:id/category: the only thing of a recorded transaction that changes in place. */
export async function changeCategory(
  dep: ChangeCategoryDependencies, req: { transactionId: string; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  if (!z.uuid().safeParse(req.transactionId).success) return NOT_FOUND;
  const parse = schema.safeParse(req.body);
  if (!parse.success) return invalidBody(parse.error);
  const category = resolveCategory(parse.data.category);
  if (category === null) return INVALID_CATEGORY;
  return dep.executor.withUserDbTransaction(claims, async (tx): Promise<ResponseHttp> => {
    if (!(await dep.transactions.changeCategory(tx, req.transactionId, category))) return NOT_FOUND;
    await dep.operation.recordEvent(tx, 'update', 'transaction', req.transactionId);
    return { status: 200, body: { id: req.transactionId, category } };
  }, { write: true });
}
