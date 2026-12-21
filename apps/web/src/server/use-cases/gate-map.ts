import { z } from 'zod';
import { cents, period } from '@dape/core';
import { requestGetUser } from './request-get-user';
import type { RequestCredentials } from './request-get-user';
import type { ResponseHttp } from './registries/handle-registry';
import { getMap } from './get-map';
import type { MapDependencies } from './get-map';
import type { ExecutorTransactional } from '../ports/executor-transactional';
import type { VerifierSession } from '../ports/verifier-session';

export interface MapGateDependencies extends MapDependencies {
  executor: ExecutorTransactional;
  verifier: VerifierSession;
}

export type MapGateResponse = ResponseHttp & { etag?: string };

const WITHOUT_SESSION: ResponseHttp = { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };

/** GET /api/map?gastoDiario=<centavos>&modo=gasto|data&alvo=aaaa-mm */
export async function handleMap(
  dep: MapGateDependencies,
  req: { query: URLSearchParams; credentials: RequestCredentials; ifNoneMatch: string | null },
): Promise<MapGateResponse> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;

  const schema = z.object({
    mode: z.enum(['spending', 'date']).default('spending'),
    spendingDaily: z.coerce.number().int().min(0).max(10_000_000).optional(),
    target: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  });
  const q = schema.safeParse(Object.fromEntries(req.query));
  if (!q.success) return { status: 422, body: { error: { field: String(q.error.issues[0]?.path[0] ?? 'query'), message: 'Confira os parâmetros do Mapa.' } } };

  const r = await dep.executor.withUserTransaction(claims, (tx) =>
    getMap(dep, tx, {
      mode: q.data.mode,
      spendingDaily: q.data.spendingDaily === undefined ? null : cents(q.data.spendingDaily),
      target: q.data.target === undefined ? null : period(q.data.target),
      ifNoneMatch: req.ifNoneMatch,
    }),
  );
  if (r.type === 'not_modified') return { status: 304, body: null, etag: r.etag };
  return { status: 200, body: r.body, etag: r.etag };
}

