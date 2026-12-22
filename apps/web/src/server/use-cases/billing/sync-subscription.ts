import { z } from 'zod';
import type { Logger } from '../../ports/logger';
import type {
  ProviderSubscription, SubscriptionChange, SubscriptionRow, SubscriptionSource, SubscriptionWriter,
} from '../../ports/subscription-sync';

export interface SyncDependencies {
  source: SubscriptionSource;
  writer: SubscriptionWriter;
  logger: Logger;
  now: () => Date;
}

export interface ProviderEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

const LATE = new Set(['past_due', 'unpaid', 'paused']);

/** What the provider's current state means for our row. `null`: leave the row as it is. */
export function subscriptionChange(p: ProviderSubscription, current: SubscriptionRow, now: Date): SubscriptionChange | null {
  if (p.status === 'incomplete' || p.status === 'incomplete_expired') return null;
  // Only the stored subscription (or a new one, once it ended) may write the row.
  if (current.subscriptionId && current.subscriptionId !== p.id && (current.status !== 'canceled' || p.status === 'canceled')) return null;
  if (!p.plan) throw new Error('unknown_price');
  const base = { plan: p.plan, cancelAtPeriodEnd: p.cancelAtPeriodEnd, customerId: p.customerId, subscriptionId: p.id };
  const since = current.pastDueSince ?? now;
  if (p.status === 'canceled') {
    return { ...base, status: 'canceled', currentPeriodEnd: p.endedAt ?? p.periodEnd, pastDueSince: p.cancellationReason === 'payment_failed' ? since : null };
  }
  if (LATE.has(p.status)) return { ...base, status: 'past_due', currentPeriodEnd: p.periodEnd, pastDueSince: since };
  return { ...base, status: p.status === 'trialing' ? 'trialing' : 'active', currentPeriodEnd: p.periodEnd, pastDueSince: null };
}

const reference = z.string().min(1);
const invoice = z.object({
  subscription: reference.nullish(),
  parent: z.object({ subscription_details: z.object({ subscription: reference.nullish() }).nullish() }).nullish(),
});

function subscriptionIdOf({ type, data }: ProviderEvent): string | null {
  if (type.startsWith('customer.subscription.')) return reference.safeParse(data.object['id']).data ?? null;
  if (type !== 'checkout.session.completed' && type !== 'invoice.paid' && type !== 'invoice.payment_failed') return null;
  const found = invoice.safeParse(data.object).data;
  return found?.subscription ?? found?.parent?.subscription_details?.subscription ?? null;
}

async function sync(dep: SyncDependencies, subscriptionId: string, event: { id: string; type: string } | null) {
  // The state is read from the provider, so events that arrive out of order cannot roll it back.
  const current = await dep.source.subscription(subscriptionId);
  if (!current.userId) return 'ignored' as const;
  const result = await dep.writer.apply(current.userId, event, (row) => {
    const change = subscriptionChange(current, row, dep.now());
    const duplicated = !change && row.subscriptionId !== null && row.subscriptionId !== current.id && current.status === 'active';
    // Charged twice: someone has to refund it by hand.
    if (duplicated) dep.logger.error({ route: 'billing/duplicate_subscription', status: 409, duration_ms: 0 });
    return change;
  });
  // A live subscription of a deleted account: cancel and refund by hand.
  if (result === 'unknown_user' && current.status !== 'canceled') dep.logger.error({ route: 'billing/orphan_subscription', status: 409, duration_ms: 0 });
  return result;
}

export async function handleProviderEvent(dep: SyncDependencies, event: ProviderEvent) {
  const subscriptionId = subscriptionIdOf(event);
  if (!subscriptionId) return 'ignored' as const;
  return sync(dep, subscriptionId, { id: event.id, type: event.type });
}

/** Daily safety net for lost webhooks. */
export async function reconcileSubscriptions(dep: SyncDependencies): Promise<{ checked: number; failed: number }> {
  const open = await dep.writer.open();
  let failed = 0;
  for (const { subscriptionId } of open) {
    try {
      await sync(dep, subscriptionId, null);
    } catch {
      failed += 1;
      dep.logger.error({ route: 'billing/reconcile', status: 500, duration_ms: 0 });
    }
  }
  return { checked: open.length, failed };
}
