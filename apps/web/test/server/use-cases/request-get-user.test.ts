import { describe, expect, it } from 'vitest';
import { SessionInvalid } from '@/server/ports/verifier-session';
import type { VerifierSession } from '@/server/ports/verifier-session';
import { requestExtractToken, requestGetUser } from '@/server/use-cases/request-get-user';

const claims = { sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' as const };
const verifierThatAccepts: VerifierSession = { verify: async (t) => (t === 'good' ? claims : Promise.reject(new SessionInvalid())) };

const base64url = (s: string) => Buffer.from(s).toString('base64url');

describe('requestExtractToken', () => {
  it('Authorization: Bearer', () => {
    expect(requestExtractToken({ authorization: 'Bearer abc.def.ghi', cookies: {} })).toBe('abc.def.ghi');
  });
  it('Supabase cookie with plain JSON', () => {
    const cookie = JSON.stringify({ access_token: 'tok-1', refresh_token: 'r' });
    expect(requestExtractToken({ authorization: null, cookies: { 'sb-abc-auth-token': cookie } })).toBe('tok-1');
  });
  it('Supabase cookie with a base64- prefix', () => {
    const cookie = 'base64-' + base64url(JSON.stringify({ access_token: 'tok-2' }));
    expect(requestExtractToken({ authorization: null, cookies: { 'sb-abc-auth-token': cookie } })).toBe('tok-2');
  });
  it('a cookie split into .0 and .1 chunks', () => {
    const integer = 'base64-' + base64url(JSON.stringify({ access_token: 'tok-3', user: { email: 'x'.repeat(40) } }));
    const method = Math.floor(integer.length / 2);
    const cookies = { 'sb-abc-auth-token.1': integer.slice(method), 'sb-abc-auth-token.0': integer.slice(0, method) };
    expect(requestExtractToken({ authorization: null, cookies })).toBe('tok-3');
  });
  it('without credentials or a corrupted cookie → null', () => {
    expect(requestExtractToken({ authorization: null, cookies: {} })).toBeNull();
    expect(requestExtractToken({ authorization: 'Basic xyz', cookies: {} })).toBeNull();
    expect(requestExtractToken({ authorization: null, cookies: { 'sb-abc-auth-token': 'lixo{' } })).toBeNull();
  });
});

describe('requestGetUser', () => {
  it('valid token → claims', async () => {
    expect(await requestGetUser({ authorization: 'Bearer good', cookies: {} }, verifierThatAccepts)).toEqual(claims);
  });
  it('without a token → null (never assumes a user)', async () => {
    expect(await requestGetUser({ authorization: null, cookies: {} }, verifierThatAccepts)).toBeNull();
  });
  it('invalid token → null', async () => {
    expect(await requestGetUser({ authorization: 'Bearer ruim', cookies: {} }, verifierThatAccepts)).toBeNull();
  });
});
