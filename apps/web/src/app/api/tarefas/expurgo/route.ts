import { NextResponse } from 'next/server';
import { rodarExpurgoDiario } from '@/server/casos-de-uso/documentos/expurgar-arquivos';
import { cronAutorizado } from '@/server/http/segredo-do-cron';
import { dependenciasDoExpurgo } from '@/server/privilegiado/composicao';

export const runtime = 'nodejs';

async function tratar(request: Request): Promise<NextResponse> {
  if (!cronAutorizado(request.headers.get('authorization'), process.env['CRON_SECRET'])) {
    return NextResponse.json({ erro: { campo: 'autorizacao', mensagem: 'Não autorizado.' } }, { status: 401 });
  }
  const r = await rodarExpurgoDiario(dependenciasDoExpurgo(), new Date());
  return NextResponse.json(r, { headers: { 'Cache-Control': 'private, no-store' } });
}

export const GET = tratar;
export const POST = tratar;
