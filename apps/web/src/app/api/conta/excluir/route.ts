import { NextResponse } from 'next/server';
import { tratarExclusao } from '@/server/casos-de-uso/conta/portao-conta';
import { dependenciasDoPortao } from '@/server/composicao';
import { credenciaisDe } from '@/server/http/credenciais';
import { dependenciasDaExclusao } from '@/server/privilegiado/composicao-exclusao';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const corpo: unknown = await request.json().catch(() => null);
  const r = await tratarExclusao({ exclusao: dependenciasDaExclusao(), verificador: dependenciasDoPortao().verificador }, { corpo, credenciais: credenciaisDe(request) });
  return NextResponse.json(r.corpo, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
