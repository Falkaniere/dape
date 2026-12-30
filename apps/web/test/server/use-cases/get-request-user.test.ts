import { describe, expect, it } from 'vitest';
import { InvalidSession } from '@/server/ports/session-verifier';
import type { SessionVerifier } from '@/server/ports/session-verifier';
import { extractTokenRequest, getRequestUser, hasSessionCookie } from '@/server/use-cases/get-request-user';

const claims = { sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' as const };
const acceptingVerifier: SessionVerifier = { verify: async (t) => (t === 'bom' ? claims : Promise.reject(new InvalidSession())) };

const base64url = (s: string) => Buffer.from(s).toString('base64url');

describe('extractTokenRequest', () => {
  it('Authorization: Bearer', () => {
    expect(extractTokenRequest({ authorization: 'Bearer abc.def.ghi', cookies: {} })).toBe('abc.def.ghi');
  });
  it('Supabase cookie with plain JSON', () => {
    const cookie = JSON.stringify({ access_token: 'tok-1', refresh_token: 'r' });
    expect(extractTokenRequest({ authorization: null, cookies: { 'sb-abc-auth-token': cookie } })).toBe('tok-1');
  });
  it('Supabase cookie with the base64- prefix', () => {
    const cookie = 'base64-' + base64url(JSON.stringify({ access_token: 'tok-2' }));
    expect(extractTokenRequest({ authorization: null, cookies: { 'sb-abc-auth-token': cookie } })).toBe('tok-2');
  });
  it('cookie split into .0 and .1 chunks', () => {
    const integer = 'base64-' + base64url(JSON.stringify({ access_token: 'tok-3', user: { email: 'x'.repeat(40) } }));
    const paymentMethod = Math.floor(integer.length / 2);
    const cookies = { 'sb-abc-auth-token.1': integer.slice(paymentMethod), 'sb-abc-auth-token.0': integer.slice(0, paymentMethod) };
    expect(extractTokenRequest({ authorization: null, cookies })).toBe('tok-3');
  });
  it('without credentials or a corrupted cookie → null', () => {
    expect(extractTokenRequest({ authorization: null, cookies: {} })).toBeNull();
    expect(extractTokenRequest({ authorization: 'Basic xyz', cookies: {} })).toBeNull();
    expect(extractTokenRequest({ authorization: null, cookies: { 'sb-abc-auth-token': 'lixo{' } })).toBeNull();
  });
});

describe('hasSessionCookie', () => {
  it('recognizes the Supabase cookie, whole or split, whatever is inside', () => {
    expect(hasSessionCookie({ 'sb-abc-auth-token': 'x' })).toBe(true);
    expect(hasSessionCookie({ 'sb-abc-auth-token.0': 'x' })).toBe(true);
    expect(hasSessionCookie({ theme: 'x', 'sb-abc-auth-token-code-verifier': 'x' })).toBe(false);
  });
});

describe('getRequestUser', () => {
  it('valid token → claims', async () => {
    expect(await getRequestUser({ authorization: 'Bearer bom', cookies: {} }, acceptingVerifier)).toEqual(claims);
  });
  it('without a token → null (never assumes a user)', async () => {
    expect(await getRequestUser({ authorization: null, cookies: {} }, acceptingVerifier)).toBeNull();
  });
  it('invalid token → null', async () => {
    expect(await getRequestUser({ authorization: 'Bearer ruim', cookies: {} }, acceptingVerifier)).toBeNull();
  });
});
