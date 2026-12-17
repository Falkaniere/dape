import { NextResponse } from 'next/server';
import { dependenciasDoPortaoDePropostas } from '@/server/composicao';
import { tratarDesfazer } from '@/server/casos-de-uso/propostas/portao-propostas';
import { credenciaisDe } from '@/server/http/credenciais';

export const runtime = 'nodejs';

export async function POST(request: Request, contexto: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await contexto.params;
  const r = await tratarDesfazer(dependenciasDoPortaoDePropostas(), { lancamentoId: id, credenciais: credenciaisDe(request) });
  return NextResponse.json(r.corpo, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
