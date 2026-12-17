import { NextResponse } from 'next/server';
import { tratarDecisaoDoLote } from '@/server/casos-de-uso/documentos/portao-documentos';
import { dependenciasDosDocumentos } from '@/server/composicao-documentos';
import { credenciaisDe } from '@/server/http/credenciais';

export const runtime = 'nodejs';

export async function POST(request: Request, contexto: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await contexto.params;
  const corpo: unknown = await request.json().catch(() => null);
  const r = await tratarDecisaoDoLote(dependenciasDosDocumentos(), { loteId: id, corpo, credenciais: credenciaisDe(request) });
  return NextResponse.json(r.corpo, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
