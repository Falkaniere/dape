import { describe, expect, it } from 'vitest';
import { normalizeCode, validateCode } from '@/components/login/validation';

describe('validateCode', () => {
  it('6 digits is valid', () => expect(validateCode('123456')).toEqual({ ok: true, code: '123456' }));
  it('ignores spaces (email paste)', () => expect(validateCode(' 123 456 ')).toEqual({ ok: true, code: '123456' }));
  it.each(['12345', '1234567', '12345a', 'abcdef', '', '12-456'])('%j is invalid', (c) => {
    expect(validateCode(c)).toEqual({ ok: false, message: 'O código tem 6 números.' });
  });
  it('normalizeCode strips only the spaces, not other non-digits', () => expect(normalizeCode('1 2 3')).toBe('123'));
});
describe('validateEmail', () => {
  it('basic format', async () => {
    const { validateEmail } = await import('@/components/login/validation');
    expect(validateEmail('a@b.co')).toBe(true);
    expect(validateEmail('without-arroba')).toBe(false);
    expect(validateEmail('a@b')).toBe(false);
  });
});
