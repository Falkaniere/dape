import { describe, expect, it, vi } from 'vitest';

const signInWithOtp = vi.fn();
const verifyOtp = vi.fn();
vi.mock('@supabase/ssr', () => ({ createBrowserClient: () => ({ auth: { signInWithOtp, verifyOtp } }) }));

import { createAuthenticatorSupabase } from '@/client/authenticator-supabase';

describe('createAuthenticatorSupabase', () => {
  const auth = createAuthenticatorSupabase('https://x.supabase.co', 'key-public');
  it('sends the code by email', async () => {
    signInWithOtp.mockResolvedValueOnce({ error: null });
    expect(await auth.sendCode('a@b.co')).toEqual({ ok: true });
    expect(signInWithOtp).toHaveBeenCalledWith({ email: 'a@b.co', options: { shouldCreateUser: true } });
  });
  it('translates a send error into a friendly message', async () => {
    signInWithOtp.mockResolvedValueOnce({ error: new Error('rate limit') });
    const r = await auth.sendCode('a@b.co');
    expect(r).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).not.toContain('rate limit');
  });
  it('verifies the email-type code', async () => {
    verifyOtp.mockResolvedValueOnce({ error: null });
    expect(await auth.verifyCode('a@b.co', '123456')).toEqual({ ok: true });
    expect(verifyOtp).toHaveBeenCalledWith({ email: 'a@b.co', token: '123456', type: 'email' });
  });
  it('wrong code → friendly message', async () => {
    verifyOtp.mockResolvedValueOnce({ error: new Error('invalid') });
    expect(await auth.verifyCode('a@b.co', '000000')).toMatchObject({ ok: false });
  });
});
