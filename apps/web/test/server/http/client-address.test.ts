import { expect, it } from 'vitest';
import { clientAddress } from '@/server/http/client-address';

it('uses the address Vercel sets, never the one the caller can write', () => {
  expect(clientAddress(new Headers({ 'x-real-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9' }))).toBe('1.2.3.4');
  expect(clientAddress(new Headers({ 'x-forwarded-for': '9.9.9.9' }))).toBe('unknown');
});
