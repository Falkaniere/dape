import { beforeAll, describe, expect, it } from 'vitest';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import type { JWK } from 'jose';
type KeyLike = CryptoKey;
import { InvalidSession } from '@/server/ports/session-verifier';
import { JwksVerifier, Hs256SecretVerifier } from '@/server/adapters/session/jwks-verifier';

const ISSUER = 'https://projeto.supabase.co/auth/v1';
const SUB = '11111111-1111-1111-1111-111111111111';

let privateValue: KeyLike;
let otherPrivate: KeyLike;
let verifier: JwksVerifier;

async function sign(key: KeyLike, over: { aud?: string; exp?: string | number; sub?: string | null; role?: string; iss?: string } = {}) {
  const jwt = new SignJWT({ role: over.role ?? 'authenticated', email: 'pessoa@exemplo.com' })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setIssuer(over.iss ?? ISSUER)
    .setAudience(over.aud ?? 'authenticated')
    .setIssuedAt()
    .setExpirationTime(over.exp ?? '1h');
  if (over.sub !== null) jwt.setSubject(over.sub ?? SUB);
  return jwt.sign(key);
}

beforeAll(async () => {
  const pair = await generateKeyPair('ES256');
  privateValue = pair.privateKey;
  otherPrivate = (await generateKeyPair('ES256')).privateKey;
  const jwk: JWK = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES256', use: 'sig' };
  verifier = new JwksVerifier({ jwks: createLocalJWKSet({ keys: [jwk] }), issuer: ISSUER });
});

describe('VerificadorJwks (ES256)', () => {
  it('valid token → user claims', async () => {
    expect(await verifier.verify(await sign(privateValue))).toEqual({ sub: SUB, email: 'pessoa@exemplo.com', role: 'authenticated' });
  });
  it('token expirado → erro', async () => {
    await expect(verifier.verify(await sign(privateValue, { exp: Math.floor(Date.now() / 1000) - 120 }))).rejects.toBeInstanceOf(InvalidSession);
  });
  it('aud errado → erro', async () => {
    await expect(verifier.verify(await sign(privateValue, { aud: 'outra-audiencia' }))).rejects.toBeInstanceOf(InvalidSession);
  });
  it('issuer errado → erro', async () => {
    await expect(verifier.verify(await sign(privateValue, { iss: 'https://outro.exemplo/auth/v1' }))).rejects.toBeInstanceOf(InvalidSession);
  });
  it('signature from another key → error', async () => {
    await expect(verifier.verify(await sign(otherPrivate))).rejects.toBeInstanceOf(InvalidSession);
  });
  it('role other than authenticated (e.g. anon) → error', async () => {
    await expect(verifier.verify(await sign(privateValue, { role: 'anon' }))).rejects.toBeInstanceOf(InvalidSession);
  });
  it('without sub or a sub that is not a UUID → error', async () => {
    await expect(verifier.verify(await sign(privateValue, { sub: null }))).rejects.toBeInstanceOf(InvalidSession);
    await expect(verifier.verify(await sign(privateValue, { sub: 'não-uuid' }))).rejects.toBeInstanceOf(InvalidSession);
  });
  it('garbage that is not a JWT → error', async () => {
    await expect(verifier.verify('isto-nao-e-um-jwt')).rejects.toBeInstanceOf(InvalidSession);
  });
  it('the token never appears in the error message', async () => {
    const token = await sign(otherPrivate);
    const error = await verifier.verify(token).catch((e: Error) => e);
    expect((error as Error).message).not.toContain(token.slice(0, 20));
  });
});

describe('VerificadorSegredoHs256 (fallback documentado)', () => {
  const secret = 'segredo-de-teste-com-mais-de-32-caracteres-aqui';
  const v = new Hs256SecretVerifier({ secret, issuer: ISSUER });
  const token = (exp = '1h') =>
    new SignJWT({ role: 'authenticated' }).setProtectedHeader({ alg: 'HS256' }).setIssuer(ISSUER).setAudience('authenticated')
      .setSubject(SUB).setExpirationTime(exp).sign(new TextEncoder().encode(secret));
  it('valid HS256 token → claims', async () => {
    expect(await v.verify(await token())).toMatchObject({ sub: SUB, role: 'authenticated' });
  });
  it('expirado → erro', async () => {
    await expect(v.verify(await token(Math.floor(Date.now() / 1000) - 120 as never))).rejects.toBeInstanceOf(InvalidSession);
  });
  it('segredo errado → erro', async () => {
    const other = new Hs256SecretVerifier({ secret: 'outro-segredo-com-mais-de-32-caracteres!!', issuer: ISSUER });
    await expect(other.verify(await token())).rejects.toBeInstanceOf(InvalidSession);
  });
});
