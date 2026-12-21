import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { createProxy } from '@/proxy';
import { SessionInvalid } from '@/server/ports/verifier-session';

const claims = { sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' as const };
const proxy = createProxy(() => ({ verify: async (t) => (t === 'good' ? claims : Promise.reject(new SessionInvalid())) }));
const req = (path: string, auth?: string) =>
  new NextRequest(`http://localhost${path}`, auth ? { headers: { authorization: auth } } : {});

describe('proxy', () => {
  it('without a session, a page redirects to /login', async () => {
    const r = await proxy(req('/map'));
    expect(r.status).toBe(307);
    expect(r.headers.get('location')).toBe('http://localhost/login');
  });
  it('without a session, the API answers 401', async () => {
    expect((await proxy(req('/api/map'))).status).toBe(401);
  });
  it('an invalid token is also 401', async () => {
    expect((await proxy(req('/api/map', 'Bearer ruim'))).status).toBe(401);
  });
  it('with a valid session, it lets through', async () => {
    const r = await proxy(req('/api/map', 'Bearer good'));
    expect(r.status).toBe(200);
  });
  it('/login is public', async () => {
    expect((await proxy(req('/login'))).status).toBe(200);
  });
});
