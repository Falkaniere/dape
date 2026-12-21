import { NextResponse } from 'next/server';
import { handleProcessing } from '@/server/use-cases/documents/documents-handler';
import { documentsDependencies } from '@/server/documents-composition';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  const r = await handleProcessing(documentsDependencies(), { documentId: id, body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
