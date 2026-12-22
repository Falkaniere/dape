import { describe, expect, it } from 'vitest';
import { billingEnabled, billingFromEnv } from '@/server/infra/billing-flag';
import { EntitlementRepositorySql } from '@/server/adapters/db/entitlement-repository-sql';

describe('BILLING_ENABLED', () => {
  it('only the exact word "true" turns billing on', () => {
    expect(billingEnabled({ BILLING_ENABLED: 'true' })).toBe(true);
    for (const value of [undefined, '', 'false', '1', 'TRUE']) expect(billingEnabled({ BILLING_ENABLED: value })).toBe(false);
  });

  it('off: there is no entitlement to check; on: the database is asked', () => {
    expect(billingFromEnv({})).toBeNull();
    expect(billingFromEnv({ BILLING_ENABLED: 'true' })).toBeInstanceOf(EntitlementRepositorySql);
  });
});
