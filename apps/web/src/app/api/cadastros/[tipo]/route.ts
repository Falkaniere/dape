import { NextResponse } from 'next/server';
import { dependenciasDoPortao } from '@/server/composicao';
import { tratarCadastro } from '@/server/casos-de-uso/cadastros/tratar-cadastro';

export const runtime = 'nodejs';

export async function POST(request: Request, contexto: { params: Promise<{ tipo: string }> }): Promise<NextResponse> {
  const { tipo } = await contexto.params;
  const corpo: unknown = await request.json().catch(() => null);
  const cookies = Object.fromEntries(
    (request.headers.get('cookie') ?? '').split(';').flatMap((p) => {
      const i = p.indexOf('=');
      return i > 0 ? [[p.slice(0, i).trim(), decodeURIComponent(p.slice(i + 1).trim())] as const] : [];
    }),
  );
  const r = await tratarCadastro(dependenciasDoPortao(), {
    tipo,
    corpo,
    credenciais: { authorization: request.headers.get('authorization'), cookies },
    chaveDoCabecalho: request.headers.get('idempotency-key'),
  });
  return NextResponse.json(r.corpo, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
