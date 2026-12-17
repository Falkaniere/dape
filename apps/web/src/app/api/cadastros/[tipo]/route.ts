import { NextResponse } from 'next/server';
import { credenciaisDe } from '@/server/http/credenciais';
import { dependenciasDoPortao } from '@/server/composicao';
import { tratarCadastro } from '@/server/casos-de-uso/cadastros/tratar-cadastro';

export const runtime = 'nodejs';

export async function POST(request: Request, contexto: { params: Promise<{ tipo: string }> }): Promise<NextResponse> {
  const { tipo } = await contexto.params;
  const corpo: unknown = await request.json().catch(() => null);
  const r = await tratarCadastro(dependenciasDoPortao(), {
    tipo,
    corpo,
    credenciais: credenciaisDe(request),
    chaveDoCabecalho: request.headers.get('idempotency-key'),
  });
  return NextResponse.json(r.corpo, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
