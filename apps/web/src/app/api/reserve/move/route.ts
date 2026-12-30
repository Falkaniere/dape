import { NextResponse } from 'next/server';
import { moveReserveDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { handleMoveReserve } from '@/server/use-cases/registry/move-reserve';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleMoveReserve(moveReserveDependencies(), { body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
