import { timingSafeEqual } from 'node:crypto';

/** `Authorization: Bearer <CRON_SECRET>` (Vercel Cron format), compared in constant time. Without a configured secret, denies. */
export function cronAuthorized(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(authorization);
  return received.length === expected.length && timingSafeEqual(received, expected);
}
