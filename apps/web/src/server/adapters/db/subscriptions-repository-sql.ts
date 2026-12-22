import type { Tx } from '../../ports/db-transaction-executor';
import type { StoredSubscription, SubscriptionsRepository } from '../../ports/subscriptions-repository';
import { sqlOf } from './with-user-db-transaction';

export class SubscriptionsRepositorySql implements SubscriptionsRepository {
  async current(tx: Tx): Promise<StoredSubscription | null> {
    const [r] = await sqlOf(tx)<{ status: StoredSubscription['status']; trial_ends_at: Date | string; stripe_customer_id: string | null; stripe_subscription_id: string | null }[]>`
      select status::text as status, trial_ends_at, stripe_customer_id, stripe_subscription_id from app.subscriptions limit 1`;
    if (!r) return null;
    return { status: r.status, trialEndsAt: new Date(r.trial_ends_at), customerId: r.stripe_customer_id, subscriptionId: r.stripe_subscription_id };
  }
}
