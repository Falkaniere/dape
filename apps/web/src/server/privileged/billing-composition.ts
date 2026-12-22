import { createConnection } from '../adapters/db/connection';
import { createStripeClient } from '../adapters/payments/stripe-client';
import { verifyStripeSignature } from '../adapters/payments/stripe-signature';
import { stripeConfig } from '../billing-composition';
import { billingEnabled } from '../infra/billing-flag';
import { createLogger } from '../infra/logger-allowlist';
import { handleProviderEvent } from '../use-cases/billing/sync-subscription';
import type { SyncDependencies } from '../use-cases/billing/sync-subscription';
import type { WebhookDependencies } from '../use-cases/billing/webhook-handler';
import { SubscriptionWriterSql } from './subscription-writer-sql';

let single: SyncDependencies | undefined;

/** `null` while billing is off. */
export function syncDependencies(): SyncDependencies | null {
  if (!billingEnabled()) return null;
  if (single) return single;
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL is not set');
  single = {
    source: createStripeClient(stripeConfig()),
    writer: new SubscriptionWriterSql(createConnection(url, 2)),
    logger: createLogger(),
    now: () => new Date(),
  };
  return single;
}

export function webhookDependencies(): WebhookDependencies | null {
  const sync = syncDependencies();
  if (!sync) return null;
  const secret = process.env['STRIPE_WEBHOOK_SECRET'];
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET is not set');
  return {
    logger: sync.logger,
    verify: (body, signature) => verifyStripeSignature(body, signature, secret, sync.now()),
    apply: (event) => handleProviderEvent(sync, event),
  };
}
