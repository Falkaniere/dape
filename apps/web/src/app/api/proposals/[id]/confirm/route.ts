import { NextResponse } from 'next/server';
import { proposalsGateDependencies } from '@/server/composition';
import { handleConfirmation } from '@/server/use-cases/proposals/gate-proposals';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as { confirm_anyway?: boolean; idempotency_key?: string } | null;
  const headerKey = request.headers.get('idempotency-key');
  const r = await handleConfirmation(proposalsGateDependencies(), {
    proposalId: id,
    body: headerKey !== null && body?.idempotency_key === undefined ? { ...body, idempotency_key: headerKey } : body,
    credentials: credentialsOf(request),
  });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
