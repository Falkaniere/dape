import { NextResponse } from 'next/server';
import { handleBatchReopening } from '@/server/use-cases/documents/documents-handler';
import { documentsDependencies } from '@/server/documents-composition';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const r = await handleBatchReopening(documentsDependencies(), { batchId: id, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
