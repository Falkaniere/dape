import { z } from 'zod';
import { cents, civilDate, parseBrlAmount } from '@dape/core';
import { getRequestUser } from './get-request-user';
import type { RequestCredentials } from './get-request-user';
import type { ResponseHttp } from './registry/handle-registry';
import type { DbTransactionExecutor } from '../ports/db-transaction-executor';
import type { PreferencesRepository } from '../ports/preferences-repository';
import type { OperationRepository } from '../ports/operation-repository';
import type { SessionVerifier } from '../ports/session-verifier';

export interface PreferencesDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  preferences: PreferencesRepository;
  operation: OperationRepository;
}

const schema = z.strictObject({
  idempotency_key: z.uuid(),
  daily_spending_text: z.string().optional(),
  surplus_strategy: z.enum(['avalanche', 'manual_order']).optional(),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

/** PUT/POST /api/map/preferences: daily spending, surplus strategy and target date of the session user. */
export async function saveMapPreferences(
  dep: PreferencesDependencies,
  req: { body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  const p = schema.safeParse(req.body);
  if (!p.success) {
    const issue = p.error.issues[0];
    const field = issue?.code === 'unrecognized_keys' ? (issue.keys[0] ?? 'body') : String(issue?.path[0] ?? 'body');
    return { status: 422, body: { error: { field, message: `Confira o campo "${field}".` } } };
  }
  const changes: Parameters<PreferencesRepository['save']>[1] = {};
  if (p.data.daily_spending_text !== undefined) {
    const text = p.data.daily_spending_text.trim();
    if (/^(r\$\s*)?0+([.,]0+)?$/i.test(text)) changes.dailySpending = cents(0);
    else {
      const v = parseBrlAmount(text);
      if (!v.ok) return { status: 422, body: { error: { field: 'daily_spending_text', message: 'Não entendi esse valor. Use algo como 50 ou 84,90.' } } };
      changes.dailySpending = v.value;
    }
  }
  if (p.data.surplus_strategy !== undefined) changes.surplusStrategy = p.data.surplus_strategy;
  if (p.data.target_date !== undefined) {
    try {
      changes.targetDate = p.data.target_date === null ? null : civilDate(p.data.target_date);
    } catch {
      return { status: 422, body: { error: { field: 'target_date', message: 'Essa data não existe.' } } };
    }
  }
  const key = p.data.idempotency_key;
  return dep.executor.withUserDbTransaction(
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
