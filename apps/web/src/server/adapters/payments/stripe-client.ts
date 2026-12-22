import { z } from 'zod';
import type { CheckoutInput, PaidPlan, PaymentProvider } from '../../ports/payment-provider';
import type { ProviderSubscription, SubscriptionSource } from '../../ports/subscription-sync';

export interface StripeConfig {
  secretKey: string;
  prices: Record<PaidPlan, string>;
  appUrl: string;
}

const API = 'https://api.stripe.com/v1';
/** Pinned so the shape of the answers does not follow the account's default version. */
export const STRIPE_VERSION = '2026-12-16.endive';
/** The Pix mandate authorizes up to the most expensive plan, so an upgrade needs no new authorization. */
const PIX_MANDATE_CENTS = 1990;

const seconds = z.number().nullish();
const subscriptionShape = z.object({
  id: z.string(),
  customer: z.string(),
  status: z.string(),
  metadata: z.record(z.string(), z.string()).nullish(),
  cancel_at_period_end: z.boolean().nullish(),
  cancel_at: seconds,
  ended_at: seconds,
  current_period_end: seconds,
  cancellation_details: z.object({ reason: z.string().nullish() }).nullish(),
  items: z.object({ data: z.array(z.object({ current_period_end: seconds, price: z.object({ id: z.string() }) })) }),
});

const instant = (s: number | null | undefined): Date | null => (s ? new Date(s * 1000) : null);

function toSubscription(body: unknown, prices: StripeConfig['prices']): ProviderSubscription {
  const parsed = subscriptionShape.safeParse(body);
  if (!parsed.success) throw new Error('stripe_invalid_response');
  const s = parsed.data;
  const item = s.items.data[0];
  return {
    id: s.id,
    customerId: s.customer,
    userId: s.metadata?.['user_id'] ?? null,
    status: s.status,
    plan: (['basic', 'plus'] as const).find((p) => prices[p] === item?.price.id) ?? null,
    periodEnd: instant(item?.current_period_end ?? s.current_period_end),
    endedAt: instant(s.ended_at),
    cancelAtPeriodEnd: Boolean(s.cancel_at_period_end || s.cancel_at),
    cancellationReason: s.cancellation_details?.reason ?? null,
  };
}

/** Stripe over its REST API. Errors carry only the status: the response body may hold personal data. */
export function createStripeClient(config: StripeConfig, find: typeof fetch = (...a) => fetch(...a)) {
  async function request(path: string, form?: Record<string, string>, method: 'GET' | 'POST' | 'DELETE' = 'POST'): Promise<unknown> {
    const response = await find(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.secretKey}`,
        'Stripe-Version': STRIPE_VERSION,
        ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      ...(form ? { body: new URLSearchParams(form).toString() } : {}),
    });
    if (!response.ok) throw new Error(`stripe_${response.status}`);
    return response.json();
  }

  async function redirect(path: string, form: Record<string, string>): Promise<{ url: string }> {
    const { url } = (await request(path, form)) as { url?: unknown };
    if (typeof url !== 'string') throw new Error('stripe_invalid_response');
    return { url };
  }

  const provider: PaymentProvider & SubscriptionSource & { cancel(id: string): Promise<void> } = {
    cancel: async (id) => {
      try {
        await request(`/subscriptions/${encodeURIComponent(id)}`, undefined, 'DELETE');
      } catch (error) {
        // Already gone at the provider.
        if (!(error instanceof Error && error.message === 'stripe_404')) throw error;
      }
    },
    subscription: async (id) => toSubscription(await request(`/subscriptions/${encodeURIComponent(id)}`, undefined, 'GET'), config.prices),
    createCheckout: (input: CheckoutInput) => redirect('/checkout/sessions', {
      mode: 'subscription',
      locale: 'pt-BR',
      client_reference_id: input.userId,
      ...(input.customerId ? { customer: input.customerId } : input.email ? { customer_email: input.email } : {}),
      'line_items[0][price]': config.prices[input.plan],
      'line_items[0][quantity]': '1',
      'subscription_data[metadata][user_id]': input.userId,
      'consent_collection[terms_of_service]': 'required',
      ...(input.trialEndsAt ? { 'subscription_data[trial_end]': String(Math.floor(input.trialEndsAt.getTime() / 1000)) } : {}),
      'payment_method_options[pix][mandate_options][amount]': String(PIX_MANDATE_CENTS),
      'payment_method_options[pix][mandate_options][payment_schedule]': 'monthly',
      success_url: `${config.appUrl}/plans?payment=success`,
      cancel_url: `${config.appUrl}/plans`,
    }),
    createPortal: (customerId) => redirect('/billing_portal/sessions', { customer: customerId, return_url: `${config.appUrl}/settings` }),
  };
  return provider;
}
