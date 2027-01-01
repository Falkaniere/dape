import { NextResponse } from 'next/server';
import { clientAddress } from '@/server/http/client-address';
import { joinWaitlist } from '@/server/use-cases/waitlist/join-waitlist';
import { signupDependencies } from '@/server/waitlist-composition';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await joinWaitlist(signupDependencies(), { body, address: clientAddress(request.headers) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
