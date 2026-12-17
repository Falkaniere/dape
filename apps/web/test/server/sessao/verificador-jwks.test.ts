import { beforeAll, describe, expect, it } from 'vitest';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import type { JWK } from 'jose';
type KeyLike = CryptoKey;
import { SessaoInvalida } from '@/server/portas/verificador-sessao';
import { VerificadorJwks, VerificadorSegredoHs256 } from '@/server/adaptadores/sessao/verificador-jwks';

const ISSUER = 'https://projeto.supabase.co/auth/v1';
const SUB = '11111111-1111-1111-1111-111111111111';

let privada: KeyLike;
let outraPrivada: KeyLike;
let verificador: VerificadorJwks;

async function assinar(chave: KeyLike, sobre: { aud?: string; exp?: string | number; sub?: string | null; role?: string; iss?: string } = {}) {
  const jwt = new SignJWT({ role: sobre.role ?? 'authenticated', email: 'pessoa@exemplo.com' })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setIssuer(sobre.iss ?? ISSUER)
    .setAudience(sobre.aud ?? 'authenticated')
    .setIssuedAt()
    .setExpirationTime(sobre.exp ?? '1h');
  if (sobre.sub !== null) jwt.setSubject(sobre.sub ?? SUB);
  return jwt.sign(chave);
}

beforeAll(async () => {
  const par = await generateKeyPair('ES256');
  privada = par.privateKey;
  outraPrivada = (await generateKeyPair('ES256')).privateKey;
  const jwk: JWK = { ...(await exportJWK(par.publicKey)), kid: 'k1', alg: 'ES256', use: 'sig' };
  verificador = new VerificadorJwks({ jwks: createLocalJWKSet({ keys: [jwk] }), issuer: ISSUER });
});

describe('VerificadorJwks (ES256)', () => {
  it('token válido → claims do usuário', async () => {
    expect(await verificador.verificar(await assinar(privada))).toEqual({ sub: SUB, email: 'pessoa@exemplo.com', role: 'authenticated' });
  });
  it('token expirado → erro', async () => {
    await expect(verificador.verificar(await assinar(privada, { exp: Math.floor(Date.now() / 1000) - 120 }))).rejects.toBeInstanceOf(SessaoInvalida);
  });
  it('aud errado → erro', async () => {
    await expect(verificador.verificar(await assinar(privada, { aud: 'outra-audiencia' }))).rejects.toBeInstanceOf(SessaoInvalida);
  });
  it('issuer errado → erro', async () => {
    await expect(verificador.verificar(await assinar(privada, { iss: 'https://outro.exemplo/auth/v1' }))).rejects.toBeInstanceOf(SessaoInvalida);
  });
  it('assinatura de outra chave → erro', async () => {
    await expect(verificador.verificar(await assinar(outraPrivada))).rejects.toBeInstanceOf(SessaoInvalida);
  });
  it('role diferente de authenticated (ex.: anon) → erro', async () => {
    await expect(verificador.verificar(await assinar(privada, { role: 'anon' }))).rejects.toBeInstanceOf(SessaoInvalida);
  });
  it('sem sub ou sub que não é UUID → erro', async () => {
    await expect(verificador.verificar(await assinar(privada, { sub: null }))).rejects.toBeInstanceOf(SessaoInvalida);
    await expect(verificador.verificar(await assinar(privada, { sub: 'não-uuid' }))).rejects.toBeInstanceOf(SessaoInvalida);
  });
  it('lixo que não é JWT → erro', async () => {
    await expect(verificador.verificar('isto-nao-e-um-jwt')).rejects.toBeInstanceOf(SessaoInvalida);
  });
  it('o token nunca aparece na mensagem de erro', async () => {
    const token = await assinar(outraPrivada);
    const erro = await verificador.verificar(token).catch((e: Error) => e);
    expect((erro as Error).message).not.toContain(token.slice(0, 20));
  });
});

describe('VerificadorSegredoHs256 (fallback documentado)', () => {
  const segredo = 'segredo-de-teste-com-mais-de-32-caracteres-aqui';
  const v = new VerificadorSegredoHs256({ segredo, issuer: ISSUER });
  const token = (exp = '1h') =>
    new SignJWT({ role: 'authenticated' }).setProtectedHeader({ alg: 'HS256' }).setIssuer(ISSUER).setAudience('authenticated')
      .setSubject(SUB).setExpirationTime(exp).sign(new TextEncoder().encode(segredo));
  it('token HS256 válido → claims', async () => {
    expect(await v.verificar(await token())).toMatchObject({ sub: SUB, role: 'authenticated' });
  });
  it('expirado → erro', async () => {
    await expect(v.verificar(await token(Math.floor(Date.now() / 1000) - 120 as never))).rejects.toBeInstanceOf(SessaoInvalida);
  });
  it('segredo errado → erro', async () => {
    const outro = new VerificadorSegredoHs256({ segredo: 'outro-segredo-com-mais-de-32-caracteres!!', issuer: ISSUER });
    await expect(outro.verificar(await token())).rejects.toBeInstanceOf(SessaoInvalida);
  });
});
