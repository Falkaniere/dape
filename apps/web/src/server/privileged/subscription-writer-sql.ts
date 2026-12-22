import type { Sql } from 'postgres';
import type { SubscriptionChange, SubscriptionRow, SubscriptionWriter } from '../ports/subscription-sync';

interface StoredRow {
  status: SubscriptionRow['status'];
  trial_ends_at: Date | string;
  past_due_since: Date | string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
}

/** The only writer of subscription status, as `service_role`. */
export class SubscriptionWriterSql implements SubscriptionWriter {
  constructor(private readonly connection: Sql) {}

  async apply(userId: string, event: { id: string; type: string } | null, decide: (current: SubscriptionRow) => SubscriptionChange | null) {
    return this.connection.begin(async (sql) => {
      await sql`set local role service_role`;
      const [r] = await sql<StoredRow[]>`
        select status::text as status, trial_ends_at, past_due_since, stripe_customer_id, stripe_subscription_id
        from app.subscriptions where user_id::text = ${userId} for update`;
      // The account may have been deleted since the checkout.
      if (!r) return 'unknown_user' as const;
      if (event) {
        const recorded = await sql`
          insert into app.billing_events (id, user_id, type) values (${event.id}, ${userId}, ${event.type})
          on conflict (id) do nothing returning id`;
        if (recorded.length === 0) return 'duplicate' as const;
      }
      const change = decide({
        status: r.status,
        trialEndsAt: new Date(r.trial_ends_at),
        pastDueSince: r.past_due_since ? new Date(r.past_due_since) : null,
        customerId: r.stripe_customer_id,
        subscriptionId: r.stripe_subscription_id,
      });
      if (change) {
        await sql`
          update app.subscriptions set
            plan = ${change.plan}, status = ${change.status},
            current_period_end = ${change.currentPeriodEnd?.toISOString() ?? null}::timestamptz,
            past_due_since = ${change.pastDueSince?.toISOString() ?? null}::timestamptz,
            cancel_at_period_end = ${change.cancelAtPeriodEnd},
            stripe_customer_id = ${change.customerId}, stripe_subscription_id = ${change.subscriptionId},
            updated_at = now()
          where user_id::text = ${userId}`;
      }
      return 'applied' as const;
    }) as Promise<'applied' | 'duplicate' | 'unknown_user'>;
  }

  /** The subscription that may still charge this user. */
  async openOf(userId: string): Promise<string | null> {
    return (await this.open()).find((s) => s.userId === userId)?.subscriptionId ?? null;
  }

  async open(): Promise<{ userId: string; subscriptionId: string }[]> {
    return this.connection.begin(async (sql) => {
      await sql`set local role service_role`;
      const rows = await sql<{ userId: string; subscriptionId: string }[]>`
        select user_id as "userId", stripe_subscription_id as "subscriptionId" from app.subscriptions
        where stripe_subscription_id is not null and status <> 'canceled'`;
      return [...rows];
    }) as Promise<{ userId: string; subscriptionId: string }[]>;
  }
}
