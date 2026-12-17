import type { CredenciaisDaRequisicao } from '../casos-de-uso/obter-usuario-da-requisicao';

/** Cabeçalho Authorization e cookies de uma `Request` padrão. */
export function credenciaisDe(request: Request): CredenciaisDaRequisicao {
  const cookies = Object.fromEntries(
    (request.headers.get('cookie') ?? '').split(';').flatMap((p) => {
      const i = p.indexOf('=');
      if (i <= 0) return [];
      const valor = p.slice(i + 1).trim();
      try {
        return [[p.slice(0, i).trim(), decodeURIComponent(valor)] as const];
      } catch {
        return [[p.slice(0, i).trim(), valor] as const];
      }
    }),
  );
  return { authorization: request.headers.get('authorization'), cookies };
}
