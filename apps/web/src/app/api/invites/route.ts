import { NextResponse } from 'next/server';
import { credentialsOf } from '@/server/http/credentials';
import { handleInvites } from '@/server/use-cases/waitlist/handle-invites';
import { invitesDependencies } from '@/server/waitlist-composition';

export const runtime = 'nodejs';

async function handle(request: Request, method: 'POST' | 'DELETE'): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleInvites(invitesDependencies(), { method, body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}

export const POST = (request: Request) => handle(request, 'POST');
export const DELETE = (request: Request) => handle(request, 'DELETE');
