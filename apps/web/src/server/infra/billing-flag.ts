import { EntitlementRepositorySql } from '../adapters/db/entitlement-repository-sql';
import type { EntitlementRepository } from '../ports/entitlement-repository';

type Env = Readonly<Record<string, string | undefined>>;

/** `BILLING_ENABLED=true` turns the plan limits on. Anything else keeps the app as it was before billing. */
export function billingEnabled(env: Env = process.env): boolean {
  return env['BILLING_ENABLED'] === 'true';
}

/** The entitlement check to apply, or `null` while billing is off. */
export function billingFromEnv(env: Env = process.env): EntitlementRepository | null {
  return billingEnabled(env) ? new EntitlementRepositorySql() : null;
}
