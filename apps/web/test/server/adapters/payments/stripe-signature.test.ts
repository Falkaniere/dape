import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyStripeSignature } from '@/server/adapters/payments/stripe-signature';

const now = new Date('2027-03-10T12:00:00Z');
const at = Math.floor(now.getTime() / 1000);
const sign = (body: string, t = at, secret = 'whsec') => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
const verify = (header: string | null, body = '{"a":1}') => verifyStripeSignature(body, header, 'whsec', now);

describe('verifyStripeSignature', () => {
  it('accepts the signature of the raw body', () => {
    expect(verify(sign('{"a":1}'))).toBe(true);
    expect(verify(`${sign('{"a":1}')},v1=${'0'.repeat(64)}`)).toBe(true);
  });

  it.each([
    ['no header', null],
    ['another secret', sign('{"a":1}', at, 'other')],
    ['another body', sign('{"a":2}')],
    ['old timestamp', sign('{"a":1}', at - 301)],
    ['no timestamp', 'v1=abc'],
    ['garbage', 'nonsense'],
  ])('refuses %s', (_name, header) => {
    expect(verify(header)).toBe(false);
  });
});
