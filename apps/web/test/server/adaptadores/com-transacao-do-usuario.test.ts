import { describe, expect, it } from 'vitest';
import { claimsDoUsuario } from '@/server/adaptadores/db/com-transacao-do-usuario';

describe('claimsDoUsuario', () => {
  it('serializa só sub, role e e-mail', () => {
    const json = claimsDoUsuario({ sub: '11111111-1111-1111-1111-111111111111', email: 'a@b.c', role: 'authenticated' });
    expect(JSON.parse(json)).toEqual({ sub: '11111111-1111-1111-1111-111111111111', email: 'a@b.c', role: 'authenticated' });
  });
  it('omite o e-mail ausente', () => {
    expect(JSON.parse(claimsDoUsuario({ sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' }))).toEqual({ sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' });
  });
  it('recusa sub que não é UUID (nunca confia em texto livre)', () => {
    expect(() => claimsDoUsuario({ sub: "u1'; drop table x;--", role: 'authenticated' })).toThrow();
  });
});
