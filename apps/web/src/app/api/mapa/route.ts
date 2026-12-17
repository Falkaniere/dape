import { NextResponse } from 'next/server';
import { dependenciasDoMapa } from '@/server/composicao';
import { tratarMapa } from '@/server/casos-de-uso/portao-mapa';
import { credenciaisDe } from '@/server/http/credenciais';

export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const r = await tratarMapa(dependenciasDoMapa(), {
    query: new URL(request.url).searchParams, credenciais: credenciaisDe(request), ifNoneMatch: request.headers.get('if-none-match'),
  });
  const headers: Record<string, string> = { 'Cache-Control': 'private, no-store' };
  if (r.etag) headers['ETag'] = r.etag;
  if (r.status === 304) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json(r.corpo, { status: r.status, headers });
}
