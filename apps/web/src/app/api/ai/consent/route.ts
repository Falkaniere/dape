import { NextResponse } from 'next/server';
import { consentDependencies } from '@/server/composition';
import { handleConsent } from '@/server/use-cases/ai/handle-consent';
import { credentialsOf } from '@/server/http/credentials';

export const runtime = 'nodejs';

async function handle(request: Request, method: 'POST' | 'DELETE'): Promise<NextResponse> {
  const body: unknown = method === 'POST' ? await request.json().catch(() => null) : null;
  const r = await handleConsent(consentDependencies(), { method, body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}

export const POST = (request: Request) => handle(request, 'POST');
export const DELETE = (request: Request) => handle(request, 'DELETE');
