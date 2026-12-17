import type { ClaimsUsuario } from '../portas/executor-transacional';
import type { VerificadorSessao } from '../portas/verificador-sessao';

export interface CredenciaisDaRequisicao {
  authorization: string | null;
  cookies: Readonly<Record<string, string>>;
}

const COOKIE_DO_SUPABASE = /^sb-.+-auth-token(?:\.(\d+))?$/;

function decodificarCookie(bruto: string): string | null {
  try {
    const texto = bruto.startsWith('base64-') ? Buffer.from(bruto.slice('base64-'.length), 'base64url').toString('utf8') : bruto;
    const token = (JSON.parse(texto) as { access_token?: unknown }).access_token;
    return typeof token === 'string' && token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

/** Token do cabeçalho `Authorization: Bearer` ou do cookie de sessão do Supabase (inclusive dividido em .0, .1…). */
export function extrairTokenDaRequisicao(c: CredenciaisDaRequisicao): string | null {
  const bearer = /^Bearer\s+(\S+)$/i.exec(c.authorization ?? '');
  if (bearer?.[1]) return bearer[1];

  const pedacos = Object.entries(c.cookies)
    .flatMap(([nome, valor]) => {
      const m = COOKIE_DO_SUPABASE.exec(nome);
      return m ? [{ nome: nome.replace(/\.\d+$/, ''), ordem: Number(m[1] ?? 0), valor }] : [];
    })
    .sort((a, b) => a.ordem - b.ordem);
  const primeiro = pedacos[0];
  if (!primeiro) return null;
  const bruto = pedacos.filter((p) => p.nome === primeiro.nome).map((p) => p.valor).join('');
  return decodificarCookie(bruto);
}

/** O `user_id` vem só daqui (sessão verificada). Qualquer falha devolve null: nunca se assume usuário. */
export async function obterUsuarioDaRequisicao(
  credenciais: CredenciaisDaRequisicao,
  verificador: VerificadorSessao,
): Promise<ClaimsUsuario | null> {
  const token = extrairTokenDaRequisicao(credenciais);
  if (token === null) return null;
  try {
    return await verificador.verificar(token);
  } catch {
    return null;
  }
}
