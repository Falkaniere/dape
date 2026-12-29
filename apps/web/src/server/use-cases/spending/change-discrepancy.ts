import { z } from 'zod';
import type { DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { DiscrepanciesRepository } from '../../ports/discrepancies-repository';
import type { OperationRepository } from '../../ports/operation-repository';
import type { SessionVerifier } from '../../ports/session-verifier';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import { invalidBody } from './invalid-body';

export interface ChangeDiscrepancyDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  discrepancies: Pick<DiscrepanciesRepository, 'setStatus'>;
  operation: Pick<OperationRepository, 'recordEvent'>;
}

const NOT_FOUND: ResponseHttp = { status: 404, body: { error: { field: 'id', message: 'Não encontrei essa pendência. Recarregue a tela.' } } };
const schema = z.strictObject({ status: z.enum(['pending', 'resolved']) });

/** POST /api/discrepancies/:id: only the user says it is solved, and may take it back. */
export async function changeDiscrepancy(
  dep: ChangeDiscrepancyDependencies, req: { discrepancyId: string; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  if (!z.uuid().safeParse(req.discrepancyId).success) return NOT_FOUND;
  const parse = schema.safeParse(req.body);
  if (!parse.success) return invalidBody(parse.error);
  const { status } = parse.data;
  return dep.executor.withUserDbTransaction(claims, async (tx): Promise<ResponseHttp> => {
    if (!(await dep.discrepancies.setStatus(tx, req.discrepancyId, status))) return NOT_FOUND;
    await dep.operation.recordEvent(tx, 'update', 'discrepancy', req.discrepancyId);
    return { status: 200, body: { id: req.discrepancyId, status } };
  }, { write: true });
}
