import { describe, expect, it } from 'vitest';
import { stripeConfig } from '@/server/billing-composition';

const env = { STRIPE_SECRET_KEY: 'sk_test', STRIPE_PRICE_BASIC: 'price_b', STRIPE_PRICE_PLUS: 'price_p', APP_URL: 'https://dape.app/' };

describe('stripeConfig', () => {
  it('reads the four variables', () => {
    expect(stripeConfig(env)).toEqual({ secretKey: 'sk_test', prices: { basic: 'price_b', plus: 'price_p' }, appUrl: 'https://dape.app' });
  });

  it('a missing variable is an error that does not print the others', () => {
    expect(() => stripeConfig({ ...env, APP_URL: undefined })).toThrow(/APP_URL/);
    expect(() => stripeConfig({ ...env, APP_URL: undefined })).not.toThrow(/sk_test/);
  });
});
