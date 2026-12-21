import { NextResponse } from 'next/server';
import { proposalsHandlerDependencies } from '@/server/composition';
import { handleUndo } from '@/server/use-cases/proposals/proposals-handler';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const r = await handleUndo(proposalsHandlerDependencies(), { transactionId: id, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
