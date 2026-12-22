import type { Tx } from './db-transaction-executor';

export interface StoredSubscription {
  status: 'trialing' | 'active' | 'past_due' | 'canceled';
  trialEndsAt: Date;
  customerId: string | null;
  subscriptionId: string | null;
}

/** The signed-in user's own subscription row (RLS: select only). */
export interface SubscriptionsRepository {
  current(tx: Tx): Promise<StoredSubscription | null>;
}
