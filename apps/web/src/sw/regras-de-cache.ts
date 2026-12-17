/** Regras de cache do service worker (só o shell). Puras, para serem testadas fora do navegador. */
export type EstrategiaDeCache = 'somente_rede' | 'revalidar';

export interface RegraDeCache {
  estrategia: EstrategiaDeCache;
  casa(contexto: { url: URL; request: Request }): boolean;
}

export function ehRotaDeApi(url: URL): boolean {
  return url.pathname === '/api' || url.pathname.startsWith('/api/');
}

const DESTINOS_DO_SHELL = new Set(['script', 'style', 'font', 'image']);

/** A ordem importa: a regra de /api vem primeiro e nada dela é cacheado. */
export const regrasDeCache: readonly RegraDeCache[] = [
  { estrategia: 'somente_rede', casa: ({ url }) => ehRotaDeApi(url) },
  { estrategia: 'revalidar', casa: ({ url, request }) => !ehRotaDeApi(url) && DESTINOS_DO_SHELL.has(request.destination) },
];
