import type { PaidPlan } from './payment-provider';
import type { StoredSubscription } from './subscriptions-repository';

/** A subscription as the payment provider sees it now. */
export interface ProviderSubscription {
  id: string;
  customerId: string;
  /** Written by our checkout into the provider's metadata. */
  userId: string | null;
  status: string;
  plan: PaidPlan | null;
  periodEnd: Date | null;
  endedAt: Date | null;
  cancelAtPeriodEnd: boolean;
  cancellationReason: string | null;
}

export interface SubscriptionSource {
  subscription(id: string): Promise<ProviderSubscription>;
}

export interface SubscriptionRow extends StoredSubscription {
  pastDueSince: Date | null;
}

export interface SubscriptionChange {
  plan: PaidPlan;
  status: StoredSubscription['status'];
  currentPeriodEnd: Date | null;
  pastDueSince: Date | null;
  cancelAtPeriodEnd: boolean;
  customerId: string;
  subscriptionId: string;
}

export interface SubscriptionWriter {
  /**
   * In one transaction: locks the user's row, records the provider event and writes what `decide` returns.
   * A repeated event changes nothing.
   */
  apply(
    userId: string,
    event: { id: string; type: string } | null,
    decide: (current: SubscriptionRow) => SubscriptionChange | null,
  ): Promise<'applied' | 'duplicate' | 'unknown_user'>;
  /** Subscriptions that may still change, for the daily reconciliation. */
  open(): Promise<{ userId: string; subscriptionId: string }[]>;
}
