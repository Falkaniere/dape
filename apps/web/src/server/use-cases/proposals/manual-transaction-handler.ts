import { z } from 'zod';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import { transactionInputSchema } from '../../validation/transaction-input';
import type { ProposalsHandlerDependencies } from './proposals-handler';
import { recordManualTransaction } from './record-manual-transaction';
import type { ManualResult } from './record-manual-transaction';

const schema = transactionInputSchema.extend({ idempotency_key: z.uuid(), confirm_anyway: z.boolean().optional() });

/** Aborts the transaction (rollback) without storing an orphan proposal when there is a duplicate or data is missing. */
class Abort extends Error {
  constructor(readonly response: ResponseHttp) {
    super('abort');
  }
}

function response(r: ManualResult): ResponseHttp {
  switch (r.type) {
    case 'created': return { status: 201, body: { transaction_id: r.transactionId, summary: r.summary, effects: r.effects } };
    case 'missing': return { status: 422, body: { error: { field: r.missing[0]?.field ?? 'data', message: r.missing[0]?.question ?? '' }, missing: r.missing, summary: r.summary } };
    case 'duplicate': return { status: 409, body: { error: { field: 'duplicate', message: 'Parece que isso já foi lançado.' }, suspicions: r.suspicions } };
    case 'unavailable': return { status: 409, body: { error: { field: 'status', message: 'Não foi possível confirmar agora.' } } };
  }
}

/** POST /api/transactions (manual form). Double click on "Salvar" creates 1 transaction (same `idempotency_key`). */
export async function handleManualTransaction(
  dep: ProposalsHandlerDependencies,
  req: { body: unknown; credentials: RequestCredentials; headerKey: string | null },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };

  const raw = typeof req.body === 'object' && req.body !== null && req.headerKey !== null && !('idempotency_key' in req.body)
    ? { ...req.body, idempotency_key: req.headerKey } : req.body;
  const parse = schema.safeParse(raw);
  if (!parse.success) {
    const issue = parse.error.issues[0];
    const field = issue?.code === 'unrecognized_keys' ? (issue.keys[0] ?? 'body') : String(issue?.path[0] ?? 'body');
    return { status: 422, body: { error: { field, message: issue?.code === 'unrecognized_keys' ? `O campo "${field}" não é aceito.` : `Confira o campo "${field}".` } } };
  }
  const { idempotency_key: key, confirm_anyway: anyway, ...input } = parse.data;

  try {
    return await dep.executor.withUserDbTransaction(
      claims,
      async (tx): Promise<ResponseHttp> => {
        const previous = await dep.operation.findIdempotency(tx, key);
        if (previous !== null) return { status: 200, body: { transaction_id: previous.resourceId, repeated: true } };
        const r = await recordManualTransaction(dep, tx, input, { confirmAnyway: anyway === true });
        if (r.type !== 'created') throw new Abort(response(r));
        await dep.operation.recordIdempotency(tx, key, '/api/transactions', 201, r.transactionId);
        await dep.operation.recordEvent(tx, 'create', 'transaction', r.transactionId);
        return response(r);
      },
      { write: true },
    );
  } catch (error) {
    if (error instanceof Abort) return error.response;
    throw error;
  }
}
