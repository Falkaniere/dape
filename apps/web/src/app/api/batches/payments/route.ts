import { NextResponse } from 'next/server';
import { documentsDependencies } from '@/server/documents-composition';
import { credentialsOf } from '@/server/http/credentials';
import { handleStatementsToConfirm } from '@/server/use-cases/documents/documents-handler';

export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const ids = (new URL(request.url).searchParams.get('ids') ?? '').split(',').filter((id) => id !== '');
  const r = await handleStatementsToConfirm(documentsDependencies(), { ids, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
