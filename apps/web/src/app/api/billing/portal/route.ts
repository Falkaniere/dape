import { NextResponse } from 'next/server';
import { billingDependencies } from '@/server/billing-composition';
import { handlePortal } from '@/server/use-cases/billing/billing-handler';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const r = await handlePortal(billingDependencies(), { credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
