import { SupabaseCodeVerifier } from '../adapters/session/supabase-code-verifier';
import type { DeletionDependencies } from '../use-cases/profile/delete-profile';
import { createConnection } from '../adapters/db/connection';
import { createStripeClient } from '../adapters/payments/stripe-client';
import { stripeConfig } from '../billing-composition';
import type { SubscriptionCancellation } from '../ports/account-deletion';
import { createLogger } from '../infra/logger-allowlist';
import { ServiceRoleStorage } from './storage-service-role';
import { readServiceRoleConfig } from './client-service-role';
import { SupabaseUserDeletion } from './user-deletion-supabase';
import { SubscriptionWriterSql } from './subscription-writer-sql';

let single: DeletionDependencies | undefined;

/** Follows the Stripe key, not BILLING_ENABLED: turning billing off must not leave a deleted account being charged. */
function subscriptionCancellation(): SubscriptionCancellation {
  if (!process.env['STRIPE_SECRET_KEY']) return { cancelFor: async () => undefined };
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL is not set');
  const stripe = createStripeClient(stripeConfig());
  const rows = new SubscriptionWriterSql(createConnection(url, 1));
  return {
    cancelFor: async (userId) => {
      const id = await rows.openOf(userId);
      if (id) await stripe.cancel(id);
    },
  };
}

/** Profile-deletion composition (single, lazy). Together with the purge, the only consumer of service_role. */
export function deletionDependencies(): DeletionDependencies {
  if (single) return single;
  const config = readServiceRoleConfig();
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const publicKey = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !publicKey) throw new Error('Public Supabase is not configured.');
  single = {
    codes: new SupabaseCodeVerifier(url, publicKey),
    storage: new ServiceRoleStorage(config),
    profiles: new SupabaseUserDeletion(config),
    subscriptions: subscriptionCancellation(),
    logger: createLogger(),
  };
  return single;
}
