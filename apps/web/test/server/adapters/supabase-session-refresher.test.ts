import { describe, expect, it, vi } from 'vitest';
import { SupabaseSessionRefresher } from '@/server/adapters/session/supabase-session-refresher';

const NAME = 'sb-abc-auth-token';
const user = { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2027-01-01T00:00:00Z' };
const session = (access: string, refresh: string, expiresAt: number) => ({ access_token: access, refresh_token: refresh, expires_at: expiresAt, expires_in: 3600, token_type: 'bearer', user });
const past = Math.floor(Date.now() / 1000) - 60;
const cookies = { other: 'x', [NAME]: JSON.stringify(session('old', 'refresh-1', past)) };
const accessIn = (value: string) => (JSON.parse(Buffer.from(value.replace('base64-', ''), 'base64url').toString('utf8')) as { access_token: string }).access_token;

const build = (find: typeof fetch) => new SupabaseSessionRefresher({ url: 'https://abc.supabase.co', publicKey: 'public', find });

describe('SupabaseSessionRefresher', () => {
  it('trades the refresh token for a new session, as cookies that must not be cached', async () => {
    const asked: string[] = [];
    const r = await build(async (url) => (asked.push(String(url)), Response.json(session('new', 'refresh-2', past + 7200)))).refresh(cookies);
    expect(asked).toEqual([expect.stringContaining('grant_type=refresh_token')]);
    expect(r.cookies.map((c) => c.name)).toEqual([NAME]);
    expect(accessIn(r.cookies[0]?.value ?? '')).toBe('new');
    expect(r.headers['Cache-Control']).toContain('no-store');
  });

  it('a refused refresh token removes the session cookie', async () => {
    const r = await build(async () => Response.json({ error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }, { status: 400 })).refresh(cookies);
    expect(r.cookies).toMatchObject([{ name: NAME, value: '', options: { maxAge: 0 } }]);
  });

  it('with the service down, gives up soon and leaves the session as it is', async () => {
    const refresher = new SupabaseSessionRefresher({ url: 'https://abc.supabase.co', publicKey: 'public', waitMs: 50, find: async () => { throw new TypeError('fetch failed'); } });
    const startedAt = performance.now();
    expect(await refresher.refresh(cookies)).toEqual({ cookies: [], headers: {} });
    expect(performance.now() - startedAt).toBeLessThan(1000);
  });

  it('without a session cookie there is nothing to ask', async () => {
    const find = vi.fn();
    expect((await build(find as never).refresh({ other: 'x' })).cookies).toEqual([]);
    expect(find).not.toHaveBeenCalled();
  });
});
