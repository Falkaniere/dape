import { NextResponse } from 'next/server';
import { dependenciasDoPortaoDePropostas } from '@/server/composicao';
import { tratarLancamentoManual } from '@/server/casos-de-uso/propostas/portao-lancamento-manual';
import { credenciaisDe } from '@/server/http/credenciais';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const corpo: unknown = await request.json().catch(() => null);
  const r = await tratarLancamentoManual(dependenciasDoPortaoDePropostas(), {
    corpo, credenciais: credenciaisDe(request), chaveDoCabecalho: request.headers.get('idempotency-key'),
  });
  return NextResponse.json(r.corpo, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
