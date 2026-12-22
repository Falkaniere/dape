import type { Tx } from './db-transaction-executor';

export type Access = 'trial' | 'paid' | 'grace' | 'read_only';

/** What the signed-in user may do now, as computed by `app.current_entitlement()`. */
export interface Entitlement {
  access: Access;
  plan: 'basic' | 'plus';
  status: 'trialing' | 'active' | 'past_due' | 'canceled';
  trialEndsAt: Date;
  currentPeriodEnd: Date | null;
  pastDueSince: Date | null;
  cancelAtPeriodEnd: boolean;
  documentsUsed: number;
  documentsLimit: number;
  aiLimitMicrousd: number;
  multiMonth: boolean;
}

export type DocumentReservation = 'ok' | 'read_only' | 'limit_reached' | 'already_read';

export interface EntitlementRepository {
  current(tx: Tx): Promise<Entitlement>;
  /** Atomic slot for one AI reading of the document. */
  reserveDocument(tx: Tx, documentId: string): Promise<DocumentReservation>;
  consumeDocument(tx: Tx, documentId: string): Promise<void>;
  releaseDocument(tx: Tx, documentId: string): Promise<void>;
  /** Same as the monthly AI reservation, against the plan's cap. */
  reserveAiCost(tx: Tx, month: string, costMaxMicrousd: number): Promise<boolean>;
}
