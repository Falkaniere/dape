export type DecisaoDeAcesso = 'liberar' | 'redirecionar_entrar' | 'negar_401';

const PUBLICOS_EXATOS = new Set(['/entrar', '/comeco', '/manifest.webmanifest', '/sw.js', '/favicon.ico', '/api/tarefas/expurgo']);
const PUBLICOS_POR_PREFIXO = ['/_next/', '/icons/'];

/** Páginas sem sessão vão para /entrar; a API responde 401. O expurgo agendado usa CRON_SECRET, não sessão. */
export function decidirAcesso(caminho: string, temSessao: boolean): DecisaoDeAcesso {
  if (temSessao) return 'liberar';
  if (caminho.includes('..')) return caminho.startsWith('/api/') ? 'negar_401' : 'redirecionar_entrar';
  if (PUBLICOS_EXATOS.has(caminho) || PUBLICOS_POR_PREFIXO.some((p) => caminho.startsWith(p))) return 'liberar';
  return caminho.startsWith('/api/') ? 'negar_401' : 'redirecionar_entrar';
}
