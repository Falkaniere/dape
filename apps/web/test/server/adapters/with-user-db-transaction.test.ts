import { describe, expect, it } from 'vitest';
import { claimsUser } from '@/server/adapters/db/with-user-db-transaction';

describe('claimsUser', () => {
  it('serializes only sub, role and e-mail', () => {
    const json = claimsUser({ sub: '11111111-1111-1111-1111-111111111111', email: 'a@b.c', role: 'authenticated' });
    expect(JSON.parse(json)).toEqual({ sub: '11111111-1111-1111-1111-111111111111', email: 'a@b.c', role: 'authenticated' });
  });
  it('omite o e-mail ausente', () => {
    expect(JSON.parse(claimsUser({ sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' }))).toEqual({ sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' });
  });
  it('refuses a sub that is not a UUID (never trusts free text)', () => {
    expect(() => claimsUser({ sub: "u1'; drop table x;--", role: 'authenticated' })).toThrow();
  });
});
