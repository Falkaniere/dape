import { NextResponse } from 'next/server';
import { dependenciasDoPortaoDePropostas } from '@/server/composicao';
import { tratarConfirmacao } from '@/server/casos-de-uso/propostas/portao-propostas';
import { credenciaisDe } from '@/server/http/credenciais';

export const runtime = 'nodejs';

export async function POST(request: Request, contexto: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await contexto.params;
  const corpo = (await request.json().catch(() => null)) as { confirmar_mesmo_assim?: boolean; idempotency_key?: string } | null;
  const chaveDoCabecalho = request.headers.get('idempotency-key');
  const r = await tratarConfirmacao(dependenciasDoPortaoDePropostas(), {
    propostaId: id,
    corpo: chaveDoCabecalho !== null && corpo?.idempotency_key === undefined ? { ...corpo, idempotency_key: chaveDoCabecalho } : corpo,
    credenciais: credenciaisDe(request),
  });
  return NextResponse.json(r.corpo, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
