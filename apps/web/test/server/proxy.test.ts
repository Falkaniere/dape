import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { createProxy } from '@/proxy';
import { InvalidSession } from '@/server/ports/session-verifier';

const claims = { sub: '11111111-1111-1111-1111-111111111111', role: 'authenticated' as const };
const proxy = createProxy(() => ({ verify: async (t) => (t === 'bom' ? claims : Promise.reject(new InvalidSession())) }));
const req = (path: string, auth?: string) =>
  new NextRequest(`http://localhost${path}`, auth ? { headers: { authorization: auth } } : {});

describe('proxy', () => {
  it('without a session, a page redirects to /sign-in', async () => {
    const r = await proxy(req('/map'));
    expect(r.status).toBe(307);
    expect(r.headers.get('location')).toBe('http://localhost/sign-in');
  });
  it('without a session, the API answers 401', async () => {
    expect((await proxy(req('/api/transactions'))).status).toBe(401);
  });
  it('an invalid token is also 401', async () => {
    expect((await proxy(req('/api/transactions', 'Bearer ruim'))).status).toBe(401);
  });
  it('with a valid session, lets through', async () => {
    const r = await proxy(req('/api/transactions', 'Bearer bom'));
    expect(r.status).toBe(200);
  });
  it('/sign-in is public', async () => {
    expect((await proxy(req('/sign-in'))).status).toBe(200);
  });
});
