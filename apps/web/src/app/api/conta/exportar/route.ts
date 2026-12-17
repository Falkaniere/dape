import { NextResponse } from 'next/server';
import { tratarExportacao } from '@/server/casos-de-uso/conta/portao-conta';
import { dependenciasDaExportacao } from '@/server/composicao-conta';
import { credenciaisDe } from '@/server/http/credenciais';

export const runtime = 'nodejs';

export async function GET(request: Request): Promise<Response> {
  const r = await tratarExportacao(dependenciasDaExportacao(), { formato: new URL(request.url).searchParams.get('formato'), credenciais: credenciaisDe(request) });
  if (r.tipo === 'erro') return NextResponse.json(r.resposta.corpo, { status: r.resposta.status });
  const codificador = new TextEncoder();
  const fluxo = new ReadableStream<Uint8Array>({
    async pull(controle) {
      const { done, value } = await r.pedacos.next();
      if (done) controle.close();
      else controle.enqueue(codificador.encode(value));
    },
  });
  return new Response(fluxo, {
    headers: { 'Content-Type': r.contentType, 'Content-Disposition': `attachment; filename="${r.nome}"`, 'Cache-Control': 'private, no-store' },
  });
}
