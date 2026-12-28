import { NextResponse } from 'next/server';
import { discrepancyDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { changeDiscrepancy } from '@/server/use-cases/spending/change-discrepancy';

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  const r = await changeDiscrepancy(discrepancyDependencies(), { discrepancyId: id, body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
