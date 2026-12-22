import { createHmac, timingSafeEqual } from 'node:crypto';

const TOLERANCE_SECONDS = 300;

/** Stripe's `Stripe-Signature` scheme: HMAC-SHA256 of "<timestamp>.<raw body>". */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, now: Date): boolean {
  const parts = (header ?? '').split(',').map((p) => p.split('=', 2));
  const timestamp = Number(parts.find(([k]) => k === 't')?.[1]);
  if (!Number.isFinite(timestamp) || Math.abs(now.getTime() / 1000 - timestamp) > TOLERANCE_SECONDS) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex'));
  return parts.some(([k, v]) => {
    const given = Buffer.from(v ?? '');
    return k === 'v1' && given.length === expected.length && timingSafeEqual(given, expected);
  });
}
