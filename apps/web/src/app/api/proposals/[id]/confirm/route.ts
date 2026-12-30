import { NextResponse } from 'next/server';
import { proposalsHandlerDependencies } from '@/server/composition';
import { handleConfirmation } from '@/server/use-cases/proposals/proposals-handler';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as { confirm_anyway?: boolean; idempotency_key?: string; category?: unknown; registry?: unknown } | null;
  const headerKey = request.headers.get('idempotency-key');
  const r = await handleConfirmation(proposalsHandlerDependencies(), {
    proposalId: id,
    body: headerKey !== null && body?.idempotency_key === undefined ? { ...body, idempotency_key: headerKey } : body,
    credentials: credentialsOf(request),
  });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
