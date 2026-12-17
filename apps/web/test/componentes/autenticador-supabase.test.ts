import { describe, expect, it, vi } from 'vitest';

const signInWithOtp = vi.fn();
const verifyOtp = vi.fn();
vi.mock('@supabase/ssr', () => ({ createBrowserClient: () => ({ auth: { signInWithOtp, verifyOtp } }) }));

import { criarAutenticadorSupabase } from '@/cliente/autenticador-supabase';

describe('criarAutenticadorSupabase', () => {
  const auth = criarAutenticadorSupabase('https://x.supabase.co', 'chave-publica');
  it('envia o código por e-mail', async () => {
    signInWithOtp.mockResolvedValueOnce({ error: null });
    expect(await auth.enviarCodigo('a@b.co')).toEqual({ ok: true });
    expect(signInWithOtp).toHaveBeenCalledWith({ email: 'a@b.co', options: { shouldCreateUser: true } });
  });
  it('traduz erro de envio em mensagem amigável', async () => {
    signInWithOtp.mockResolvedValueOnce({ error: new Error('rate limit') });
    const r = await auth.enviarCodigo('a@b.co');
    expect(r).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).not.toContain('rate limit');
  });
  it('verifica o código do tipo e-mail', async () => {
    verifyOtp.mockResolvedValueOnce({ error: null });
    expect(await auth.verificarCodigo('a@b.co', '123456')).toEqual({ ok: true });
    expect(verifyOtp).toHaveBeenCalledWith({ email: 'a@b.co', token: '123456', type: 'email' });
  });
  it('código errado → mensagem amigável', async () => {
    verifyOtp.mockResolvedValueOnce({ error: new Error('invalid') });
    expect(await auth.verificarCodigo('a@b.co', '000000')).toMatchObject({ ok: false });
  });
});
