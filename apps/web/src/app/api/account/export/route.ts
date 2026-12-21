import { NextResponse } from 'next/server';
import { handleExport } from '@/server/use-cases/account/gate-account';
import { exportDependencies } from '@/server/composition-account';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function GET(request: Request): Promise<Response> {
  const r = await handleExport(exportDependencies(), { format: new URL(request.url).searchParams.get('format'), credentials: credentialsOf(request) });
  if (r.type === 'error') return NextResponse.json(r.response.body, { status: r.response.status });
  const encoder = new TextEncoder();
  const flow = new ReadableStream<Uint8Array>({
    async pull(control) {
      const { done, value } = await r.pieces.next();
      if (done) control.close();
      else control.enqueue(encoder.encode(value));
    },
  });
  return new Response(flow, {
    headers: { 'Content-Type': r.contentType, 'Content-Disposition': `attachment; filename="${r.name}"`, 'Cache-Control': 'private, no-store' },
  });
}
