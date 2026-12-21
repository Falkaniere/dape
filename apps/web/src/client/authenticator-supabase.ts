import { createBrowserClient } from '@supabase/ssr';
import type { Authenticator } from './authenticator';

/** The only use of `@supabase/ssr`: the Auth flow. Data and rules always go through the app's server. */
export function createAuthenticatorSupabase(
  url = process.env['NEXT_PUBLIC_SUPABASE_URL'] ?? '',
  keyPublic = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'] ?? '',
): Authenticator {
  // Created only on first use: the page is prerendered at build time, without the environment variables.
  let created: ReturnType<typeof createBrowserClient> | undefined;
  const get = () => (created ??= createBrowserClient(url, keyPublic));
  return {
    async sendCode(email) {
      const { error } = await get().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      return error ? { ok: false, message: 'Não deu para enviar o código agora. Tente de novo em instantes.' } : { ok: true };
    },
    async verifyCode(email, code) {
      const { error } = await get().auth.verifyOtp({ email, token: code, type: 'email' });
      return error ? { ok: false, message: 'Esse código não confere ou já venceu. Peça um novo.' } : { ok: true };
    },
  };
}
