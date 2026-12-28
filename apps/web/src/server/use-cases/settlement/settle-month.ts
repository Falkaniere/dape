import { z } from 'zod';
import { formatBrDate, formatBrl } from '@dape/core';
import type { Tx } from '../../ports/db-transaction-executor';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ProposalsHandlerDependencies } from '../proposals/proposals-handler';
import { recordManualTransaction } from '../proposals/record-manual-transaction';
import type { ResponseHttp } from '../registry/handle-registry';
import { getMonthSettlement } from './get-month-settlement';
import type { SettlementItem } from './get-month-settlement';

const schema = z.strictObject({ idempotency_key: z.uuid(), ids: z.array(z.uuid()).min(1).max(500) });

/** Paying a statement is not a new expense: the purchases already are. */
const RECORDED_AS = { bill: 'expense', statement: 'statement_payment', income: 'income' } as const;

async function record(dep: ProposalsHandlerDependencies, tx: Tx, item: SettlementItem): Promise<string> {
  const r = await recordManualTransaction(dep, tx, {
    type: RECORDED_AS[item.type], amount_text: formatBrl(item.amount), description: item.description,
    date_text: formatBrDate(item.settledOn), payment_method_id: item.accountId, destination_id: null, installments_text: null, interest_text: null,
    category: null, reversed_transaction_id: null, link_id: item.id, nickname_counterpart: null,
  }, { confirmAnyway: true });
  // Throwing rolls the whole request back: either every chosen item is recorded or none is.
  if (r.type !== 'created') throw new Error(`Settlement not recorded: ${r.type}`);
  await dep.operation.recordEvent(tx, 'create', 'transaction', r.transactionId);
  return r.transactionId;
}

/** POST /api/map/settlement: the chosen bills, statements and incomes of the month were already in the reported balance. */
export async function handleSettleMonth(
  dep: ProposalsHandlerDependencies,
  req: { body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return { status: 422, body: { error: { field: 'ids', message: 'Marque pelo menos um item.' } } };
  const { idempotency_key: key, ids } = parsed.data;

  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<ResponseHttp> => {
      if ((await dep.operation.findIdempotency(tx, key)) !== null) return { status: 200, body: { transaction_ids: [], repeated: true } };
      const { snapshot } = await dep.snapshot.load(tx);
      const settlement = getMonthSettlement(snapshot, dep.clock.today());
      const chosen = settlement?.items.filter((i) => ids.includes(i.id)) ?? [];
      if (settlement === null || chosen.length !== new Set(ids).size) {
        return { status: 409, body: { error: { field: 'ids', message: 'Essa lista mudou. Recarregue a página e marque de novo.' } } };
      }
      const transactionIds: string[] = [];
      for (const item of chosen) transactionIds.push(await record(dep, tx, item));
      await dep.operation.recordIdempotency(tx, key, '/api/map/settlement', 200, null);
      return { status: 200, body: { transaction_ids: transactionIds } };
    },
    { write: true },
  );
}
