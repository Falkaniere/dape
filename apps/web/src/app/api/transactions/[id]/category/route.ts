import { NextResponse } from 'next/server';
import { proposalsHandlerDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { changeCategory } from '@/server/use-cases/spending/change-category';

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  const r = await changeCategory(proposalsHandlerDependencies(), { transactionId: id, body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
