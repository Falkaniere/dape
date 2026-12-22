import { describe, expect, it } from 'vitest';
import { handleCheckout, handlePortal } from '@/server/use-cases/billing/billing-handler';
import type { BillingHandlerDependencies } from '@/server/use-cases/billing/billing-handler';
import type { CheckoutInput } from '@/server/ports/payment-provider';
import type { StoredSubscription } from '@/server/ports/subscriptions-repository';
import type { Tx } from '@/server/ports/db-transaction-executor';

const cred = { authorization: 'Bearer jwt', cookies: {} };
const subscription = (over: Partial<StoredSubscription> = {}): StoredSubscription => ({
  status: 'trialing', trialEndsAt: new Date('2027-03-08T12:00:00Z'), customerId: null, subscriptionId: null, ...over,
});

function build(options: { row?: StoredSubscription; authenticated?: boolean; off?: boolean; broken?: boolean } = {}) {
  const checkouts: CheckoutInput[] = [];
  const logged: unknown[] = [];
  const dep: BillingHandlerDependencies = {
    verifier: { verify: async () => { if (options.authenticated === false) throw new Error('x'); return { sub: 'u1', email: 'a@test.dev', role: 'authenticated' }; } },
    executor: { withUserDbTransaction: async (_c, fn) => fn({} as Tx) },
    subscriptions: { current: async () => options.row ?? subscription() },
    clock: { today: () => '2027-03-01' as never, now: () => new Date('2027-03-01T12:00:00Z') },
    logger: { info: () => undefined, error: (e) => void logged.push(e) },
    payments: options.off ? null : {
      createCheckout: async (i) => { if (options.broken) throw new Error('stripe_500'); checkouts.push(i); return { url: 'https://pay' }; },
      createPortal: async (c) => ({ url: `https://portal/${c}` }),
    },
  };
  return { dep, checkouts, logged };
}

const checkout = (m: ReturnType<typeof build>, body: unknown = { plan: 'basic' }) => handleCheckout(m.dep, { body, credentials: cred });

describe('handleCheckout', () => {
  it('returns the provider URL; the user id and e-mail come from the session', async () => {
    const m = build();
    expect(await checkout(m)).toEqual({ status: 200, body: { url: 'https://pay' } });
    expect(m.checkouts[0]).toEqual({ userId: 'u1', email: 'a@test.dev', customerId: null, plan: 'basic', trialEndsAt: new Date('2027-03-08T12:00:00Z') });
  });

  it('with less than 48 h of trial left, the charge starts now (provider minimum)', async () => {
    const m = build({ row: subscription({ trialEndsAt: new Date('2027-03-03T11:00:00Z') }) });
    await checkout(m);
    expect(m.checkouts[0]?.trialEndsAt).toBeNull();
  });

  it.each([
    [{ authenticated: false }, { plan: 'basic' }, 401],
    [{}, { plan: 'gold' }, 422],
    [{}, { plan: 'basic', user_id: 'x' }, 422],
    [{ off: true }, { plan: 'basic' }, 404],
    [{ row: subscription({ status: 'active', subscriptionId: 'sub_1' }) }, { plan: 'plus' }, 409],
    [{ broken: true }, { plan: 'basic' }, 502],
  ])('%o %o → %i', async (options, body, status) => {
    expect((await checkout(build(options), body)).status).toBe(status);
  });

  it('a cancelled subscription can subscribe again', async () => {
    const m = build({ row: subscription({ status: 'canceled', subscriptionId: 'sub_1', customerId: 'cus_1' }) });
    expect((await checkout(m)).status).toBe(200);
    expect(m.checkouts[0]?.customerId).toBe('cus_1');
  });
});

describe('handlePortal', () => {
  it('opens the portal of the stored customer', async () => {
    const r = await handlePortal(build({ row: subscription({ customerId: 'cus_9' }) }).dep, { credentials: cred });
    expect(r).toEqual({ status: 200, body: { url: 'https://portal/cus_9' } });
  });

  it('without a customer there is nothing to manage', async () => {
    expect((await handlePortal(build().dep, { credentials: cred })).status).toBe(409);
  });
});
