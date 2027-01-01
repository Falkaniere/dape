import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { createProxy } from '@/proxy';
import { InvalidSession } from '@/server/ports/session-verifier';
import type { SessionRefresh } from '@/server/ports/session-refresher';

const NAME = 'sb-abc-auth-token';
const claims = { sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' as const };
const sessionCookie = (token: string) => JSON.stringify({ access_token: token });
const renewed: SessionRefresh = { cookies: [{ name: NAME, value: sessionCookie('bom'), options: { path: '/' } }], headers: { 'Cache-Control': 'private, no-store' } };
const ended: SessionRefresh = { cookies: [{ name: NAME, value: '', options: { path: '/', maxAge: 0 } }], headers: {} };

const build = (answer: () => Promise<SessionRefresh> = async () => ended) => {
  const refresh = vi.fn(answer);
  const proxy = createProxy(() => ({ verify: async (t) => (t === 'bom' ? claims : Promise.reject(new InvalidSession())) }), () => ({ refresh }));
  return { proxy, refresh };
};
const req = (path: string, headers: Record<string, string> = {}) => new NextRequest(`http://localhost${path}`, { headers });
const withCookie = (path: string, token: string) => req(path, { cookie: `theme=x; ${NAME}=${encodeURIComponent(sessionCookie(token))}` });

describe('proxy', () => {
  it('without a session, a page redirects to /sign-in', async () => {
    const { proxy, refresh } = build();
    const r = await proxy(req('/map'));
    expect(r.status).toBe(307);
    expect(r.headers.get('location')).toBe('http://localhost/sign-in');
    expect(refresh).not.toHaveBeenCalled();
  });
  it('without a session, the bare address goes to /onboarding', async () => {
    expect((await build().proxy(req('/'))).headers.get('location')).toBe('http://localhost/onboarding');
  });
  it('without a session, the API answers 401 with the reason the screens show', async () => {
    const r = await build().proxy(req('/api/transactions'));
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: { field: 'session', message: 'Sua sessão terminou. Entre de novo para continuar.' } });
  });
  it('an invalid token in the header is also 401, and is never renewed', async () => {
    const { proxy, refresh } = build();
    expect((await proxy(req('/api/transactions', { authorization: 'Bearer ruim' }))).status).toBe(401);
    expect(refresh).not.toHaveBeenCalled();
  });
  it('with a valid session, lets through without renewing', async () => {
    const { proxy, refresh } = build();
    expect((await proxy(withCookie('/api/transactions', 'bom'))).status).toBe(200);
    expect((await proxy(req('/api/transactions', { authorization: 'Bearer bom' }))).status).toBe(200);
    expect(refresh).not.toHaveBeenCalled();
  });
  it('/sign-in and the service worker are public, and do not renew anything', async () => {
    const { proxy, refresh } = build();
    expect((await proxy(req('/sign-in'))).status).toBe(200);
    expect((await proxy(withCookie('/sw.js', 'velho'))).status).toBe(200);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('renews an expired session: the page gets the new one and so does the browser', async () => {
    const { proxy, refresh } = build(async () => renewed);
    const r = await proxy(withCookie('/now', 'velho'));
    expect(r.status).toBe(200);
    expect(refresh).toHaveBeenCalledWith({ theme: 'x', [NAME]: sessionCookie('velho') });
    const forwarded = decodeURIComponent(r.headers.get('x-middleware-request-cookie') ?? '');
    expect(forwarded).toContain('bom');
    expect(forwarded).toContain('theme=x');
    expect(forwarded).not.toContain('velho');
    expect(r.cookies.get(NAME)?.value).toBe(sessionCookie('bom'));
    expect(r.headers.get('cache-control')).toBe('private, no-store');
  });
  it('a session that really ended is removed from the browser', async () => {
    const page = await build().proxy(withCookie('/now', 'velho'));
    expect(page.headers.get('location')).toBe('http://localhost/sign-in');
    expect(page.cookies.get(NAME)).toMatchObject({ value: '', maxAge: 0 });
    const api = await build().proxy(withCookie('/api/transactions', 'velho'));
    expect(api.status).toBe(401);
    expect(api.cookies.get(NAME)).toMatchObject({ value: '', maxAge: 0 });
  });
  it('when the renewal fails for another reason, the cookie is kept for the next try', async () => {
    const r = await build(async () => Promise.reject(new Error('offline'))).proxy(withCookie('/api/transactions', 'velho'));
    expect(r.status).toBe(401);
    expect(r.headers.get('set-cookie')).toBeNull();
  });
});
