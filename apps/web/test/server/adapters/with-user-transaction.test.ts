import { describe, expect, it } from 'vitest';
import { userClaims } from '@/server/adapters/db/with-user-transaction';

describe('userClaims', () => {
  it('serializes only sub, role and email', () => {
    const json = userClaims({ sub: '11111111-1111-1111-1111-111111111111', email: 'a@b.c', role: 'authenticated' });
    expect(JSON.parse(json)).toEqual({ sub: '11111111-1111-1111-1111-111111111111', email: 'a@b.c', role: 'authenticated' });
  });
  it('omite o e-mail ausente', () => {
    expect(JSON.parse(userClaims({ sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' }))).toEqual({ sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' });
  });
  it('refuses a sub that is not a UUID (never trusts free text)', () => {
    expect(() => userClaims({ sub: "u1'; drop table x;--", role: 'authenticated' })).toThrow();
  });
});
