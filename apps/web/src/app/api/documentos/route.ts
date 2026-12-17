import { NextResponse } from 'next/server';
import { tratarUpload } from '@/server/casos-de-uso/documentos/tratar-upload';
import { dependenciasDoUpload } from '@/server/composicao-documentos';
import { credenciaisDe } from '@/server/http/credenciais';
import { LIMITE_DE_PDF_BYTES } from '@/server/casos-de-uso/documentos/tipos-de-arquivo';

export const runtime = 'nodejs';

/** POST /api/documentos: multipart com o campo `arquivo`. O tipo é decidido pelos bytes, não pelo nome. */
export async function POST(request: Request): Promise<NextResponse> {
  const tamanho = Number(request.headers.get('content-length') ?? '0');
  if (tamanho > LIMITE_DE_PDF_BYTES + 1024 * 1024) {
    return NextResponse.json({ erro: { campo: 'arquivo', mensagem: 'O arquivo é grande demais. O limite é 10 MB para fotos e 20 MB para PDFs.' } }, { status: 413 });
  }
  const formulario = await request.formData().catch(() => null);
  const arquivo = formulario?.get('arquivo');
  if (!(arquivo instanceof File)) {
    return NextResponse.json({ erro: { campo: 'arquivo', mensagem: 'Envie um arquivo no campo "arquivo".' } }, { status: 422 });
  }
  const r = await tratarUpload(dependenciasDoUpload(), { bytes: new Uint8Array(await arquivo.arrayBuffer()), credenciais: credenciaisDe(request) });
  return NextResponse.json(r.corpo, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
