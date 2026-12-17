import { dependenciasDoChat } from '@/server/composicao-chat';
import { validarEntradaDoChat } from '@/server/casos-de-uso/ia/tratar-chat';
import { conversar } from '@/server/ia/orquestrador';
import { credenciaisDe } from '@/server/http/credenciais';

export const runtime = 'nodejs';
export const maxDuration = 60;

const SEM_CACHE = { 'Cache-Control': 'private, no-store' };

/**
 * Resposta em NDJSON: a linha `processando` sai na hora (a tela mostra "pensando") e a última linha traz o resultado.
 * Sessão ou corpo inválidos saem antes, como JSON normal com o status HTTP.
 */
export async function POST(request: Request): Promise<Response> {
  const dep = dependenciasDoChat();
  const corpo: unknown = await request.json().catch(() => null);
  const entrada = await validarEntradaDoChat(dep, { corpo, credenciais: credenciaisDe(request) });
  if (!entrada.ok) return Response.json(entrada.resposta.corpo, { status: entrada.resposta.status, headers: SEM_CACHE });

  const codificador = new TextEncoder();
  const linha = (valor: unknown): Uint8Array => codificador.encode(`${JSON.stringify(valor)}\n`);
  const fluxo = new ReadableStream<Uint8Array>({
    async start(controle) {
      controle.enqueue(linha({ tipo: 'processando' }));
      controle.enqueue(linha(await conversar(dep.chat, entrada.claims, entrada.texto)));
      controle.close();
    },
  });
  return new Response(fluxo, { status: 200, headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...SEM_CACHE } });
}
