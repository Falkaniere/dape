import { createBrowserClient } from '@supabase/ssr';
import type { Authenticator, SignOut } from './authenticator';

/** What Supabase Auth answers when the database refuses the new user (`app.guard_signup`, sign-up by invitation). */
const REFUSED_BY_DATABASE = 'Database error saving new user';
const NOT_INVITED = 'Este e-mail ainda não tem conta nem convite. Confira se é o mesmo do convite ou entre na lista de espera.';
const NOT_SENT = 'Não deu para enviar o código agora. Tente de novo em instantes.';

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
      if (!error) return { ok: true };
      return { ok: false, message: error.message.includes(REFUSED_BY_DATABASE) ? NOT_INVITED : NOT_SENT };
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
