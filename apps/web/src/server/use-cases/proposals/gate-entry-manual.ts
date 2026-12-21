import { z } from 'zod';
import { requestGetUser } from '../request-get-user';
import type { RequestCredentials } from '../request-get-user';
import type { ResponseHttp } from '../registries/handle-registry';
import { schemaInputEntry } from '../../validation/input-entry';
import type { ProposalsGateDependencies } from './gate-proposals';
import { recordEntryManual } from './record-entry-manual';
import type { ResultManual } from './record-entry-manual';

const schema = schemaInputEntry.extend({ idempotency_key: z.uuid(), confirm_anyway: z.boolean().optional() });

/** Aborts the transaction (rollback) without saving an orphan proposal when there is a duplicate or data is missing. */
class Abort extends Error {
  constructor(readonly response: ResponseHttp) {
    super('abort');
  }
}

function response(r: ResultManual): ResponseHttp {
  switch (r.type) {
    case 'created': return { status: 201, body: { entry_id: r.entryId, summary: r.summary, effects: r.effects } };
    case 'missing': return { status: 422, body: { error: { field: r.missing[0]?.field ?? 'data', message: r.missing[0]?.question ?? '' }, missing: r.missing, summary: r.summary } };
    case 'duplicate': return { status: 409, body: { error: { field: 'duplicate', message: 'Parece que isso já foi lançado.' }, suspicious: r.suspicious } };
    case 'unavailable': return { status: 409, body: { error: { field: 'status', message: 'Não foi possível confirmar agora.' } } };
  }
}

/** POST /api/entries (manual form). A double click on "Salvar" creates 1 entry (same `idempotency_key`). */
export async function handleEntryManual(
  dep: ProposalsGateDependencies,
  req: { body: unknown; credentials: RequestCredentials; headerKey: string | null },
): Promise<ResponseHttp> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };

  const gross = typeof req.body === 'object' && req.body !== null && req.headerKey !== null && !('idempotency_key' in req.body)
    ? { ...req.body, idempotency_key: req.headerKey } : req.body;
  const parse = schema.safeParse(gross);
  if (!parse.success) {
    const issue = parse.error.issues[0];
    const field = issue?.code === 'unrecognized_keys' ? (issue.keys[0] ?? 'body') : String(issue?.path[0] ?? 'body');
    return { status: 422, body: { error: { field, message: issue?.code === 'unrecognized_keys' ? `O campo "${field}" não é aceito.` : `Confira o campo "${field}".` } } };
  }
  const { idempotency_key: key, confirm_anyway: sameSo, ...input } = parse.data;

  try {
    return await dep.executor.withUserTransaction(
      claims,
      async (tx): Promise<ResponseHttp> => {
        const previous = await dep.operation.findIdempotency(tx, key);
        if (previous !== null) return { status: 200, body: { entry_id: previous.resourceId, repeated: true } };
        const r = await recordEntryManual(dep, tx, input, { confirmAnyway: sameSo === true });
        if (r.type !== 'created') throw new Abort(response(r));
        await dep.operation.recordIdempotency(tx, key, '/api/entries', 201, r.entryId);
        await dep.operation.recordEvent(tx, 'create', 'entry', r.entryId);
        return response(r);
      },
      { write: true },
    );
  } catch (error) {
    if (error instanceof Abort) return error.response;
    throw error;
  }
}
