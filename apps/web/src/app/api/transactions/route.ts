import { NextResponse } from 'next/server';
import { proposalsHandlerDependencies } from '@/server/composition';
import { handleManualTransaction } from '@/server/use-cases/proposals/manual-transaction-handler';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleManualTransaction(proposalsHandlerDependencies(), {
    body, credentials: credentialsOf(request), headerKey: request.headers.get('idempotency-key'),
  });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
