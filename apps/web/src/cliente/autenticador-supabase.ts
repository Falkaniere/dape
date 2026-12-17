import { createBrowserClient } from '@supabase/ssr';
import type { Autenticador } from './autenticador';

/** Único uso do `@supabase/ssr`: o fluxo de Auth. Dados e regras passam sempre pelo servidor do app. */
export function criarAutenticadorSupabase(
  url = process.env['NEXT_PUBLIC_SUPABASE_URL'] ?? '',
  chavePublica = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'] ?? '',
): Autenticador {
  // Criado só no primeiro uso: a página é pré-renderizada no build, sem as variáveis de ambiente.
  let criado: ReturnType<typeof createBrowserClient> | undefined;
  const obter = () => (criado ??= createBrowserClient(url, chavePublica));
  return {
    async enviarCodigo(email) {
      const { error } = await obter().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      return error ? { ok: false, mensagem: 'Não deu para enviar o código agora. Tente de novo em instantes.' } : { ok: true };
    },
    async verificarCodigo(email, codigo) {
      const { error } = await obter().auth.verifyOtp({ email, token: codigo, type: 'email' });
      return error ? { ok: false, mensagem: 'Esse código não confere ou já venceu. Peça um novo.' } : { ok: true };
    },
  };
}
