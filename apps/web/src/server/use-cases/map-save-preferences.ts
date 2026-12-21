import { z } from 'zod';
import { cents, dateCivil, parseValueBR } from '@dape/core';
import { requestGetUser } from './request-get-user';
import type { RequestCredentials } from './request-get-user';
import type { ResponseHttp } from './registries/handle-registry';
import type { ExecutorTransactional } from '../ports/executor-transactional';
import type { RepositoryPreferences } from '../ports/repository-preferences';
import type { RepositoryOperation } from '../ports/repository-operation';
import type { VerifierSession } from '../ports/verifier-session';

export interface PreferencesDependencies {
  executor: ExecutorTransactional;
  verifier: VerifierSession;
  preferences: RepositoryPreferences;
  operation: RepositoryOperation;
}

const schema = z.strictObject({
  idempotency_key: z.uuid(),
  spending_daily_text: z.string().optional(),
  strategy_surplus: z.enum(['avalanche', 'manual_order']).optional(),
  date_target: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

/** PUT/POST /api/map/preferences: daily spending, surplus strategy and target date of the session's user. */
export async function mapSavePreferences(
  dep: PreferencesDependencies,
  req: { body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  const p = schema.safeParse(req.body);
  if (!p.success) {
    const issue = p.error.issues[0];
    const field = issue?.code === 'unrecognized_keys' ? (issue.keys[0] ?? 'body') : String(issue?.path[0] ?? 'body');
    return { status: 422, body: { error: { field, message: `Confira o campo "${field}".` } } };
  }
  const changes: Parameters<RepositoryPreferences['save']>[1] = {};
  if (p.data.spending_daily_text !== undefined) {
    const text = p.data.spending_daily_text.trim();
    if (/^(r\$\s*)?0+([.,]0+)?$/i.test(text)) changes.spendingDaily = cents(0);
    else {
      const v = parseValueBR(text);
      if (!v.ok) return { status: 422, body: { error: { field: 'spending_daily_text', message: 'Não entendi esse valor. Use algo como 50 ou 84,90.' } } };
      changes.spendingDaily = v.value;
    }
  }
  if (p.data.strategy_surplus !== undefined) changes.strategySurplus = p.data.strategy_surplus;
  if (p.data.date_target !== undefined) {
    try {
      changes.dateTarget = p.data.date_target === null ? null : dateCivil(p.data.date_target);
    } catch {
      return { status: 422, body: { error: { field: 'date_target', message: 'Essa data não existe.' } } };
    }
  }
  const key = p.data.idempotency_key;
  return dep.executor.withUserTransaction(
    claims,
    async (tx): Promise<ResponseHttp> => {
      if ((await dep.operation.findIdempotency(tx, key)) !== null) return { status: 200, body: { repeated: true } };
      await dep.preferences.save(tx, changes);
      await dep.operation.recordIdempotency(tx, key, '/api/map/preferences', 200, null);
      await dep.operation.recordEvent(tx, 'update', 'preferences', null);
      return { status: 200, body: { ok: true } };
    },
    { write: true },
  );
}
