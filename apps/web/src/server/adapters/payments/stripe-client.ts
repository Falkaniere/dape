import type { CheckoutInput, PaidPlan, PaymentProvider } from '../../ports/payment-provider';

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

  const provider: PaymentProvider = {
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
