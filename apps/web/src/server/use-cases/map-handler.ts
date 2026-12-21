import { z } from 'zod';
import { cents, referenceMonth } from '@dape/core';
import { getRequestUser } from './get-request-user';
import type { RequestCredentials } from './get-request-user';
import type { ResponseHttp } from './registry/handle-registry';
import { getMap } from './get-map';
import type { MapDependencies } from './get-map';
import type { DbTransactionExecutor } from '../ports/db-transaction-executor';
import type { SessionVerifier } from '../ports/session-verifier';

export interface MapHandlerDependencies extends MapDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
}

export type MapHandlerResponse = ResponseHttp & { etag?: string };

const WITHOUT_SESSION: ResponseHttp = { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };

/** GET /api/mapa?dailySpending=<centavos>&mode=spending|data&target=aaaa-mm */
export async function handleMap(
  dep: MapHandlerDependencies,
  req: { query: URLSearchParams; credentials: RequestCredentials; ifNoneMatch: string | null },
): Promise<MapHandlerResponse> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;

  const schema = z.object({
    mode: z.enum(['spending', 'date']).default('spending'),
    dailySpending: z.coerce.number().int().min(0).max(10_000_000).optional(),
    target: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  });
  const q = schema.safeParse(Object.fromEntries(req.query));
  if (!q.success) return { status: 422, body: { error: { field: String(q.error.issues[0]?.path[0] ?? 'query'), message: 'Confira os parâmetros do Mapa.' } } };

  const r = await dep.executor.withUserDbTransaction(claims, (tx) =>
    getMap(dep, tx, {
      mode: q.data.mode,
      dailySpending: q.data.dailySpending === undefined ? null : cents(q.data.dailySpending),
      target: q.data.target === undefined ? null : referenceMonth(q.data.target),
      ifNoneMatch: req.ifNoneMatch,
    }),
  );
  if (r.type === 'not_modified') return { status: 304, body: null, etag: r.etag };
  return { status: 200, body: r.body, etag: r.etag };
}

