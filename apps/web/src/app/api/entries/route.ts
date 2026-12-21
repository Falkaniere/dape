import { NextResponse } from 'next/server';
import { proposalsGateDependencies } from '@/server/composition';
import { handleEntryManual } from '@/server/use-cases/proposals/gate-entry-manual';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleEntryManual(proposalsGateDependencies(), {
    body, credentials: credentialsOf(request), headerKey: request.headers.get('idempotency-key'),
  });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
