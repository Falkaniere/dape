import { z } from 'zod';
import { parseBrlAmount } from '@dape/core';
import { resolveCategory } from '@/categories';
import type { CategoryCeilingsRepository } from '../../ports/category-ceilings-repository';
import type { DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { OperationRepository } from '../../ports/operation-repository';
import type { SessionVerifier } from '../../ports/session-verifier';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import { INVALID_CATEGORY, invalidBody } from './invalid-body';

export interface CategoryCeilingDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  ceilings: CategoryCeilingsRepository;
  operation: OperationRepository;
  ids: () => string;
}

/** `amount_text` null removes the ceiling (or creates a category without one). */
const schema = z.strictObject({ category: z.string(), amount_text: z.string().nullable() });

/** POST /api/category-ceilings. Saving the same thing twice changes nothing, so it needs no idempotency key. */
export async function saveCategoryCeiling(dep: CategoryCeilingDependencies, req: { body: unknown; credentials: RequestCredentials }): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  const parse = schema.safeParse(req.body);
  if (!parse.success) return invalidBody(parse.error);
  const category = resolveCategory(parse.data.category);
  if (category === null) return INVALID_CATEGORY;
  const amount = parse.data.amount_text === null ? null : parseBrlAmount(parse.data.amount_text);
  if (amount !== null && (!amount.ok || amount.value <= 0)) {
    return { status: 422, body: { error: { field: 'amount_text', message: 'Não entendi esse valor. Use algo como 450 ou 1.100.' } } };
  }
  return dep.executor.withUserDbTransaction(claims, async (tx): Promise<ResponseHttp> => {
    await dep.ceilings.save(tx, { category, amount: amount === null ? null : amount.value, newId: dep.ids() });
    await dep.operation.recordEvent(tx, 'update', 'category_ceiling', null);
    return { status: 200, body: { category } };
  }, { write: true });
}
