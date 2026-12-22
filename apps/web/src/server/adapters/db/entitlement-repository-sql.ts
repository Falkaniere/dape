import type { Tx } from '../../ports/db-transaction-executor';
import type { DocumentReservation, Entitlement, EntitlementRepository } from '../../ports/entitlement-repository';
import { sqlOf } from './with-user-db-transaction';

interface Row {
  access: Entitlement['access'];
  plan: Entitlement['plan'] | null;
  status: Entitlement['status'] | null;
  trial_ends_at: Date | string | null;
  current_period_end: Date | string | null;
  past_due_since: Date | string | null;
  cancel_at_period_end: boolean;
  documents_used: number;
  documents_limit: number;
  ai_limit_microusd: string;
  multi_month: boolean;
}

const dateOrNull = (value: Date | string | null): Date | null => (value === null ? null : new Date(value));

export class EntitlementRepositorySql implements EntitlementRepository {
  async current(tx: Tx): Promise<Entitlement> {
    const [r] = await sqlOf(tx)<Row[]>`select * from app.current_entitlement()`;
    if (!r) throw new Error('current_entitlement returned no row');
    return {
      access: r.access,
      plan: r.plan ?? 'basic',
      status: r.status ?? 'canceled',
      trialEndsAt: new Date(r.trial_ends_at ?? 0),
      currentPeriodEnd: dateOrNull(r.current_period_end),
      pastDueSince: dateOrNull(r.past_due_since),
      cancelAtPeriodEnd: r.cancel_at_period_end,
      documentsUsed: r.documents_used,
      documentsLimit: r.documents_limit,
      aiLimitMicrousd: Number(r.ai_limit_microusd),
      multiMonth: r.multi_month,
    };
  }

  async reserveDocument(tx: Tx, documentId: string): Promise<DocumentReservation> {
    const [r] = await sqlOf(tx)<{ result: DocumentReservation }[]>`select app.reserve_document(${documentId}::uuid) as result`;
    if (!r) throw new Error('reserve_document returned no row');
    return r.result;
  }

  async consumeDocument(tx: Tx, documentId: string): Promise<void> {
    await sqlOf(tx)`select app.consume_document(${documentId}::uuid)`;
  }

  async releaseDocument(tx: Tx, documentId: string): Promise<void> {
    await sqlOf(tx)`select app.release_document(${documentId}::uuid)`;
  }

  async reserveAiCost(tx: Tx, month: string, costMax: number): Promise<boolean> {
    const [r] = await sqlOf(tx)<{ ok: boolean }[]>`select app.reserve_plan_ai_cost(${month}::date, ${costMax}::bigint) as ok`;
    return r?.ok === true;
  }
}
