import { SupabaseCodeVerifier } from '../adapters/session/supabase-code-verifier';
import type { DeletionDependencies } from '../use-cases/profile/delete-profile';
import { createLogger } from '../infra/logger-allowlist';
import { ServiceRoleStorage } from './storage-service-role';
import { readServiceRoleConfig } from './client-service-role';
import { SupabaseUserDeletion } from './user-deletion-supabase';

let single: DeletionDependencies | undefined;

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
    logger: createLogger(),
  };
  return single;
}
