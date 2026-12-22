import { SubscriptionsRepositorySql } from './adapters/db/subscriptions-repository-sql';
import { createStripeClient } from './adapters/payments/stripe-client';
import type { StripeConfig } from './adapters/payments/stripe-client';
import type { BillingHandlerDependencies } from './use-cases/billing/billing-handler';
import { handlerDependencies } from './composition';
import { billingEnabled } from './infra/billing-flag';
import { createLogger } from './infra/logger-allowlist';

export function stripeConfig(env: Readonly<Record<string, string | undefined>> = process.env): StripeConfig {
  const secretKey = env['STRIPE_SECRET_KEY'];
  const basic = env['STRIPE_PRICE_BASIC'];
  const plus = env['STRIPE_PRICE_PLUS'];
  const appUrl = env['APP_URL'];
  if (!secretKey || !basic || !plus || !appUrl) throw new Error('Billing is on but STRIPE_SECRET_KEY, STRIPE_PRICE_BASIC, STRIPE_PRICE_PLUS or APP_URL is missing.');
  return { secretKey, prices: { basic, plus }, appUrl: appUrl.replace(/\/$/, '') };
}

let single: BillingHandlerDependencies | undefined;

export function billingDependencies(): BillingHandlerDependencies {
  if (single) return single;
  const base = handlerDependencies();
  single = {
    verifier: base.verifier,
    executor: base.executor,
    clock: base.clock,
    logger: createLogger(),
    subscriptions: new SubscriptionsRepositorySql(),
    payments: billingEnabled() ? createStripeClient(stripeConfig()) : null,
  };
  return single;
}
