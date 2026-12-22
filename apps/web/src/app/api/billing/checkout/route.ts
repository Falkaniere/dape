import { NextResponse } from 'next/server';
import { billingDependencies } from '@/server/billing-composition';
import { handleCheckout } from '@/server/use-cases/billing/billing-handler';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleCheckout(billingDependencies(), { body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
