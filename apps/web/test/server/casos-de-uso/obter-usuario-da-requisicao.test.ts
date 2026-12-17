import { describe, expect, it } from 'vitest';
import { SessaoInvalida } from '@/server/portas/verificador-sessao';
import type { VerificadorSessao } from '@/server/portas/verificador-sessao';
import { extrairTokenDaRequisicao, obterUsuarioDaRequisicao } from '@/server/casos-de-uso/obter-usuario-da-requisicao';

const claims = { sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' as const };
const verificadorQueAceita: VerificadorSessao = { verificar: async (t) => (t === 'bom' ? claims : Promise.reject(new SessaoInvalida())) };

const base64url = (s: string) => Buffer.from(s).toString('base64url');

describe('extrairTokenDaRequisicao', () => {
  it('Authorization: Bearer', () => {
    expect(extrairTokenDaRequisicao({ authorization: 'Bearer abc.def.ghi', cookies: {} })).toBe('abc.def.ghi');
  });
  it('cookie do Supabase com JSON puro', () => {
    const cookie = JSON.stringify({ access_token: 'tok-1', refresh_token: 'r' });
    expect(extrairTokenDaRequisicao({ authorization: null, cookies: { 'sb-abc-auth-token': cookie } })).toBe('tok-1');
  });
  it('cookie do Supabase com prefixo base64-', () => {
    const cookie = 'base64-' + base64url(JSON.stringify({ access_token: 'tok-2' }));
    expect(extrairTokenDaRequisicao({ authorization: null, cookies: { 'sb-abc-auth-token': cookie } })).toBe('tok-2');
  });
  it('cookie dividido em pedaços .0 e .1', () => {
    const inteiro = 'base64-' + base64url(JSON.stringify({ access_token: 'tok-3', user: { email: 'x'.repeat(40) } }));
    const meio = Math.floor(inteiro.length / 2);
    const cookies = { 'sb-abc-auth-token.1': inteiro.slice(meio), 'sb-abc-auth-token.0': inteiro.slice(0, meio) };
    expect(extrairTokenDaRequisicao({ authorization: null, cookies })).toBe('tok-3');
  });
  it('sem credenciais ou cookie corrompido → null', () => {
    expect(extrairTokenDaRequisicao({ authorization: null, cookies: {} })).toBeNull();
    expect(extrairTokenDaRequisicao({ authorization: 'Basic xyz', cookies: {} })).toBeNull();
    expect(extrairTokenDaRequisicao({ authorization: null, cookies: { 'sb-abc-auth-token': 'lixo{' } })).toBeNull();
  });
});

describe('obterUsuarioDaRequisicao', () => {
  it('token válido → claims', async () => {
    expect(await obterUsuarioDaRequisicao({ authorization: 'Bearer bom', cookies: {} }, verificadorQueAceita)).toEqual(claims);
  });
  it('sem token → null (nunca assume usuário)', async () => {
    expect(await obterUsuarioDaRequisicao({ authorization: null, cookies: {} }, verificadorQueAceita)).toBeNull();
  });
  it('token inválido → null', async () => {
    expect(await obterUsuarioDaRequisicao({ authorization: 'Bearer ruim', cookies: {} }, verificadorQueAceita)).toBeNull();
  });
});
