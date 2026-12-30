import { createBrowserClient } from '@supabase/ssr';
import type { Authenticator, SignOut } from './authenticator';

/** The only use of `@supabase/ssr`: the Auth flow. Data and rules always go through the app server. */
export function createAuthenticatorSupabase(
  url = process.env['NEXT_PUBLIC_SUPABASE_URL'] ?? '',
  publicKey = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'] ?? '',
): Authenticator & SignOut {
  // Created only on first use: the page is prerendered at build time, without the environment variables.
  let created: ReturnType<typeof createBrowserClient> | undefined;
  const get = () => (created ??= createBrowserClient(url, publicKey));
  return {
    async sendCode(email) {
      const { error } = await get().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      return error ? { ok: false, message: 'Não deu para enviar o código agora. Tente de novo em instantes.' } : { ok: true };
    },
    async verifyCode(email, code) {
      const { error } = await get().auth.verifyOtp({ email, token: code, type: 'email' });
      return error ? { ok: false, message: 'Esse código não confere ou já venceu. Peça um novo.' } : { ok: true };
    },
    async signOut() {
      // `local` removes the cookies before asking the server to forget the refresh token.
      await get().auth.signOut({ scope: 'local' }).catch(() => undefined);
    },
  };
}
