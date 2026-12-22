import { describe, expect, it } from 'vitest';
import { createStripeClient } from '@/server/adapters/payments/stripe-client';

const config = { secretKey: 'sk_test_x', prices: { basic: 'price_basic', plus: 'price_plus' }, appUrl: 'https://dape.app' };

function build(body: unknown = { url: 'https://checkout.stripe.test/s' }, status = 200) {
  const calls: { url: string; init: RequestInit; form: Record<string, string> }[] = [];
  const find = (async (url: string, init: RequestInit) => {
    calls.push({ url, init, form: Object.fromEntries(new URLSearchParams((init.body as string | undefined) ?? '')) });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { client: createStripeClient(config, find), calls };
}

const input = { userId: 'u1', email: 'a@test.dev', customerId: null, plan: 'plus' as const, trialEndsAt: null };

describe('Stripe client', () => {
  it('creates a subscription checkout with the server-side user id and a Pix mandate that allows the upgrade', async () => {
    const m = build();
    expect(await m.client.createCheckout(input)).toEqual({ url: 'https://checkout.stripe.test/s' });
    const call = m.calls[0]!;
    expect(call.url).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(call.init.headers).toMatchObject({ Authorization: 'Bearer sk_test_x', 'Content-Type': 'application/x-www-form-urlencoded' });
    expect(call.form).toEqual({
      mode: 'subscription',
      locale: 'pt-BR',
      client_reference_id: 'u1',
      customer_email: 'a@test.dev',
      'line_items[0][price]': 'price_plus',
      'line_items[0][quantity]': '1',
      'subscription_data[metadata][user_id]': 'u1',
      'consent_collection[terms_of_service]': 'required',
      'payment_method_options[pix][mandate_options][amount]': '1990',
      'payment_method_options[pix][mandate_options][payment_schedule]': 'monthly',
      success_url: 'https://dape.app/plans?payment=success',
      cancel_url: 'https://dape.app/plans',
    });
  });

  it('reuses the customer and keeps the rest of the trial', async () => {
    const m = build();
    await m.client.createCheckout({ ...input, customerId: 'cus_1', trialEndsAt: new Date('2027-03-08T12:00:00Z') });
    expect(m.calls[0]!.form).toMatchObject({ customer: 'cus_1', 'subscription_data[trial_end]': '1804507200' });
    expect(m.calls[0]!.form['customer_email']).toBeUndefined();
  });

  it('opens the customer portal', async () => {
    const m = build({ url: 'https://billing.stripe.test/p' });
    expect(await m.client.createPortal('cus_1')).toEqual({ url: 'https://billing.stripe.test/p' });
    expect(m.calls[0]!.url).toBe('https://api.stripe.com/v1/billing_portal/sessions');
    expect(m.calls[0]!.form).toEqual({ customer: 'cus_1', return_url: 'https://dape.app/settings' });
  });

  it('an HTTP error carries only the status', async () => {
    const m = build({ error: { message: 'secret detail' } }, 402);
    await expect(m.client.createPortal('cus_1')).rejects.toThrow(/^stripe_402$/);
  });

  it('an answer without a URL is an error', async () => {
    await expect(build({}).client.createPortal('cus_1')).rejects.toThrow('stripe_invalid_response');
  });

  it('reads a subscription', async () => {
    const m = build({
      id: 'sub_1', customer: 'cus_1', status: 'active', metadata: { user_id: 'u1' }, cancel_at_period_end: false, cancel_at: 1804507200,
      items: { data: [{ current_period_end: 1804507200, price: { id: 'price_plus' } }] },
    });
    expect(await m.client.subscription('sub_1')).toEqual({
      id: 'sub_1', customerId: 'cus_1', userId: 'u1', status: 'active', plan: 'plus', periodEnd: new Date('2027-03-08T12:00:00Z'),
      endedAt: null, cancelAtPeriodEnd: true, cancellationReason: null,
    });
    expect(m.calls[0]!.init.method).toBe('GET');
  });

  it('cancels a subscription; one already gone is fine, other failures are not', async () => {
    const ok = build({});
    await ok.client.cancel('sub_1');
    expect(ok.calls[0]).toMatchObject({ url: 'https://api.stripe.com/v1/subscriptions/sub_1', init: { method: 'DELETE' } });
    await expect(build({}, 404).client.cancel('sub_1')).resolves.toBeUndefined();
    await expect(build({}, 500).client.cancel('sub_1')).rejects.toThrow('stripe_500');
  });
});
