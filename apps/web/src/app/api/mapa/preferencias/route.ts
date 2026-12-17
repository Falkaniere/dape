import { NextResponse } from 'next/server';
import { dependenciasDasPreferencias } from '@/server/composicao';
import { salvarPreferenciasDoMapa } from '@/server/casos-de-uso/salvar-preferencias-do-mapa';
import { credenciaisDe } from '@/server/http/credenciais';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const corpo: unknown = await request.json().catch(() => null);
  const r = await salvarPreferenciasDoMapa(dependenciasDasPreferencias(), { corpo, credenciais: credenciaisDe(request) });
  return NextResponse.json(r.corpo, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
