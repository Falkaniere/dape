import { NextResponse } from 'next/server';
import { handleUpload } from '@/server/use-cases/documents/handle-upload';
import { uploadDependencies } from '@/server/composition-documents';
import { credentialsOf } from '@/server/http/credentials';
import { PDF_BYTES_LIMIT } from '@/server/use-cases/documents/file-types';

export const runtime = 'nodejs';

/** POST /api/documents: multipart with the `file` field. The type is decided by the bytes, not by the name. */
export async function POST(request: Request): Promise<NextResponse> {
  const size = Number(request.headers.get('content-length') ?? '0');
  if (size > PDF_BYTES_LIMIT + 1024 * 1024) {
    return NextResponse.json({ error: { field: 'file', message: 'O arquivo é grande demais. O limite é 10 MB para fotos e 20 MB para PDFs.' } }, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: { field: 'file', message: 'Envie um arquivo no campo "arquivo".' } }, { status: 422 });
  }
  const r = await handleUpload(uploadDependencies(), { bytes: new Uint8Array(await file.arrayBuffer()), credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
