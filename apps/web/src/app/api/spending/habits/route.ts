import { NextResponse } from 'next/server';
import { habitsDependencies } from '@/server/documents-composition';
import { credentialsOf } from '@/server/http/credentials';
import { announceHabits } from '@/server/use-cases/spending/announce-habits';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await announceHabits(habitsDependencies(), { body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
