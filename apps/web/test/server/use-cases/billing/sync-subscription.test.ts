import { describe, expect, it } from 'vitest';
import { handleProviderEvent, reconcileSubscriptions, subscriptionChange } from '@/server/use-cases/billing/sync-subscription';
import type { ProviderSubscription, SubscriptionRow, SubscriptionWriter } from '@/server/ports/subscription-sync';

const now = new Date('2027-03-10T12:00:00Z');
const periodEnd = new Date('2027-04-10T12:00:00Z');
const provider = (over: Partial<ProviderSubscription> = {}): ProviderSubscription => ({
  id: 'sub_1', customerId: 'cus_1', userId: 'u1', status: 'active', plan: 'plus',
  periodEnd, endedAt: null, cancelAtPeriodEnd: false, cancellationReason: null, ...over,
});
const row = (over: Partial<SubscriptionRow> = {}): SubscriptionRow => ({
  status: 'trialing', trialEndsAt: new Date('2027-03-08T00:00:00Z'), customerId: null, subscriptionId: null, pastDueSince: null, ...over,
});

describe('subscriptionChange', () => {
  const change = (p: Partial<ProviderSubscription>, r: Partial<SubscriptionRow> = {}) => subscriptionChange(provider(p), row(r), now);

  it('an active subscription', () => {
    expect(change({})).toEqual({ plan: 'plus', status: 'active', currentPeriodEnd: periodEnd, pastDueSince: null, cancelAtPeriodEnd: false, customerId: 'cus_1', subscriptionId: 'sub_1' });
  });

  it.each(['past_due', 'unpaid', 'paused'])('%s starts the grace period once', (status) => {
    expect(change({ status })).toMatchObject({ status: 'past_due', pastDueSince: now });
    const since = new Date('2027-03-05T00:00:00Z');
    expect(change({ status }, { pastDueSince: since })).toMatchObject({ pastDueSince: since });
  });

  it('a cancellation or refund ends access when it happened', () => {
    const endedAt = new Date('2027-03-09T00:00:00Z');
    expect(change({ status: 'canceled', endedAt }, { subscriptionId: 'sub_1', status: 'active' }))
      .toMatchObject({ status: 'canceled', currentPeriodEnd: endedAt, pastDueSince: null });
  });

  it('a cancellation for non-payment keeps the delay', () => {
    expect(change({ status: 'canceled', cancellationReason: 'payment_failed' }, { subscriptionId: 'sub_1' })).toMatchObject({ pastDueSince: now });
  });

  it.each(['incomplete', 'incomplete_expired'])('%s was never paid: nothing changes', (status) => {
    expect(change({ status })).toBeNull();
  });

  it('a second subscription does not replace an open one', () => {
    expect(change({ id: 'sub_2' }, { status: 'active', subscriptionId: 'sub_1' })).toBeNull();
    expect(change({ id: 'sub_2', status: 'canceled' }, { status: 'canceled', subscriptionId: 'sub_1' })).toBeNull();
    expect(change({ id: 'sub_2' }, { status: 'canceled', subscriptionId: 'sub_1' })).toMatchObject({ subscriptionId: 'sub_2' });
  });

  it('an unknown price is an error, so the provider retries', () => {
    expect(() => change({ plan: null })).toThrow('unknown_price');
  });
});

function build(options: { current?: ProviderSubscription; result?: 'applied' | 'duplicate' | 'unknown_user'; broken?: boolean } = {}) {
  const asked: string[] = [];
  const applied: { userId: string; event: unknown }[] = [];
  const errors: unknown[] = [];
  const writer: SubscriptionWriter = {
    apply: async (userId, event, decide) => { applied.push({ userId, event }); decide(row()); return options.result ?? 'applied'; },
    open: async () => [{ userId: 'u1', subscriptionId: 'sub_1' }, { userId: 'u2', subscriptionId: 'sub_2' }],
  };
  return {
    asked, applied, errors,
    dep: {
      writer,
      source: { subscription: async (id: string) => { asked.push(id); if (options.broken && id === 'sub_1') throw new Error('stripe_500'); return options.current ?? provider({ id }); } },
      logger: { info: () => undefined, error: (e: unknown) => void errors.push(e) },
      now: () => now,
    },
  };
}

describe('handleProviderEvent', () => {
  it.each([
    ['checkout.session.completed', { subscription: 'sub_1' }],
    ['customer.subscription.updated', { id: 'sub_1' }],
    ['customer.subscription.deleted', { id: 'sub_1' }],
    ['invoice.paid', { subscription: 'sub_1' }],
    ['invoice.payment_failed', { parent: { subscription_details: { subscription: 'sub_1' } } }],
  ])('%s reads the subscription from the provider and records the event', async (type, object) => {
    const m = build();
    expect(await handleProviderEvent(m.dep, { id: 'evt_1', type, data: { object } })).toBe('applied');
    expect(m.asked).toEqual(['sub_1']);
    expect(m.applied).toEqual([{ userId: 'u1', event: { id: 'evt_1', type } }]);
  });

  it.each([
    ['mandate.updated', { id: 'mandate_1' }],
    ['checkout.session.completed', { subscription: null }],
  ])('%s without a subscription is ignored', async (type, object) => {
    const m = build();
    expect(await handleProviderEvent(m.dep, { id: 'evt_1', type, data: { object } })).toBe('ignored');
    expect(m.asked).toEqual([]);
  });

  it('a subscription without our user id is ignored', async () => {
    const m = build({ current: provider({ userId: null }) });
    expect(await handleProviderEvent(m.dep, { id: 'e', type: 'invoice.paid', data: { object: { subscription: 'sub_1' } } })).toBe('ignored');
  });
});

describe('orphan subscription', () => {
  it('a live subscription without an account is logged', async () => {
    const m = build({ result: 'unknown_user' });
    await handleProviderEvent(m.dep, { id: 'e', type: 'invoice.paid', data: { object: { subscription: 'sub_1' } } });
    expect(m.errors).toContainEqual({ route: 'billing/orphan_subscription', status: 409, duration_ms: 0 });
  });
});

describe('reconcileSubscriptions', () => {
  it('rereads each open subscription and keeps going after a failure', async () => {
    const m = build({ broken: true });
    expect(await reconcileSubscriptions(m.dep)).toEqual({ checked: 2, failed: 1 });
    expect(m.applied).toEqual([{ userId: 'u1', event: null }]);
  });
});
