import { NextResponse } from 'next/server';
import { proposalsHandlerDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { handleSettleStatement } from '@/server/use-cases/bills/settle-statement';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleSettleStatement(proposalsHandlerDependencies(), { body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
