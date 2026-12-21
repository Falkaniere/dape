import { CodeSupabaseVerifier } from '../adapters/session/verifier-code-supabase';
import type { DeletionDependencies } from '../use-cases/account/delete-account';
import { createLogger } from '../infra/logger-allowlist';
import { StorageServiceRole } from './storage-service-role';
import { parseConfigurationServiceRole } from './client-service-role';
import { UserSupabaseDeletion } from './user-supabase-deletion';

let unique: DeletionDependencies | undefined;

/** Account deletion composition (single, lazy). Together with the purge, it is the only consumer of service_role. */
export function deletionDependencies(): DeletionDependencies {
  if (unique) return unique;
  const config = parseConfigurationServiceRole();
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const keyPublic = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !keyPublic) throw new Error('Public Supabase not configured.');
  unique = {
    codes: new CodeSupabaseVerifier(url, keyPublic),
    storage: new StorageServiceRole(config),
    users: new UserSupabaseDeletion(config),
    logger: createLogger(),
  };
  return unique;
}
