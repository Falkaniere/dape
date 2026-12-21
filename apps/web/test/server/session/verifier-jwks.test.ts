import { beforeAll, describe, expect, it } from 'vitest';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import type { JWK } from 'jose';
type KeyLike = CryptoKey;
import { SessionInvalid } from '@/server/ports/verifier-session';
import { VerifierJwks, VerifierSecretHs256 } from '@/server/adapters/session/verifier-jwks';

const ISSUER = 'https://project.supabase.co/auth/v1';
const Sub = '11111111-1111-1111-1111-111111111111';

let privateValue: KeyLike;
let otherPrivate: KeyLike;
let verifier: VerifierJwks;

async function sign(key: KeyLike, about: { aud?: string; exp?: string | number; sub?: string | null; role?: string; iss?: string } = {}) {
  const jwt = new SignJWT({ role: about.role ?? 'authenticated', email: 'person@example.com' })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setIssuer(about.iss ?? ISSUER)
    .setAudience(about.aud ?? 'authenticated')
    .setIssuedAt()
    .setExpirationTime(about.exp ?? '1h');
  if (about.sub !== null) jwt.setSubject(about.sub ?? Sub);
  return jwt.sign(key);
}

beforeAll(async () => {
  const pair = await generateKeyPair('ES256');
  privateValue = pair.privateKey;
  otherPrivate = (await generateKeyPair('ES256')).privateKey;
  const jwk: JWK = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES256', use: 'sig' };
  verifier = new VerifierJwks({ jwks: createLocalJWKSet({ keys: [jwk] }), issuer: ISSUER });
});

describe('VerificadorJwks (ES256)', () => {
  it('valid token → user claims', async () => {
    expect(await verifier.verify(await sign(privateValue))).toEqual({ sub: Sub, email: 'person@example.com', role: 'authenticated' });
  });
  it('token expirado → erro', async () => {
    await expect(verifier.verify(await sign(privateValue, { exp: Math.floor(Date.now() / 1000) - 120 }))).rejects.toBeInstanceOf(SessionInvalid);
  });
  it('aud errado → erro', async () => {
    await expect(verifier.verify(await sign(privateValue, { aud: 'other-audience' }))).rejects.toBeInstanceOf(SessionInvalid);
  });
  it('issuer errado → erro', async () => {
    await expect(verifier.verify(await sign(privateValue, { iss: 'https://other.example/auth/v1' }))).rejects.toBeInstanceOf(SessionInvalid);
  });
  it('signature from another key → error', async () => {
    await expect(verifier.verify(await sign(otherPrivate))).rejects.toBeInstanceOf(SessionInvalid);
  });
  it('a role other than authenticated (e.g. anon) → error', async () => {
    await expect(verifier.verify(await sign(privateValue, { role: 'anon' }))).rejects.toBeInstanceOf(SessionInvalid);
  });
  it('without sub or a sub that is not a UUID → error', async () => {
    await expect(verifier.verify(await sign(privateValue, { sub: null }))).rejects.toBeInstanceOf(SessionInvalid);
    await expect(verifier.verify(await sign(privateValue, { sub: 'não-uuid' }))).rejects.toBeInstanceOf(SessionInvalid);
  });
  it('garbage that is not a JWT → error', async () => {
    await expect(verifier.verify('this-not-and-one-jwt')).rejects.toBeInstanceOf(SessionInvalid);
  });
  it('the token never shows up in the error message', async () => {
    const token = await sign(otherPrivate);
    const error = await verifier.verify(token).catch((e: Error) => e);
    expect((error as Error).message).not.toContain(token.slice(0, 20));
  });
});

describe('VerificadorSegredoHs256 (fallback documentado)', () => {
  const secret = 'test-secret-with-32-characters-here-more';
  const v = new VerifierSecretHs256({ secret, issuer: ISSUER });
  const token = (exp = '1h') =>
    new SignJWT({ role: 'authenticated' }).setProtectedHeader({ alg: 'HS256' }).setIssuer(ISSUER).setAudience('authenticated')
      .setSubject(Sub).setExpirationTime(exp).sign(new TextEncoder().encode(secret));
  it('valid HS256 token → claims', async () => {
    expect(await v.verify(await token())).toMatchObject({ sub: Sub, role: 'authenticated' });
  });
  it('expirado → erro', async () => {
    await expect(v.verify(await token(Math.floor(Date.now() / 1000) - 120 as never))).rejects.toBeInstanceOf(SessionInvalid);
  });
  it('segredo errado → erro', async () => {
    const other = new VerifierSecretHs256({ secret: 'other-secret-with-32-characters-more!!', issuer: ISSUER });
    await expect(other.verify(await token())).rejects.toBeInstanceOf(SessionInvalid);
  });
});
