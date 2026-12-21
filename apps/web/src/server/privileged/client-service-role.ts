/**
 * The ONLY place that reads the service_role key. Only `server/privileged/**`, the purge route and the account-deletion route
 * may import this directory (lint rule `no-restricted-imports`).
 */
export interface ConfigurationServiceRole {
  url: string;
  key: string;
}

export function parseConfigurationServiceRole(env: Readonly<Record<string, string | undefined>> = process.env): ConfigurationServiceRole {
  const url = env['SUPABASE_URL'] ?? env['NEXT_PUBLIC_SUPABASE_URL'];
  const key = env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) throw new Error('Service configuration missing (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).');
  return { url, key };
}
