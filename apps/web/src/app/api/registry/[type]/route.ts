import { NextResponse } from 'next/server';
import { credentialsOf } from '@/server/http/credentials';
import { handlerDependencies } from '@/server/composition';
import { handleRegistry } from '@/server/use-cases/registry/handle-registry';

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ type: string }> }): Promise<NextResponse> {
  const { type } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  const r = await handleRegistry(handlerDependencies(), {
    type,
    body,
    credentials: credentialsOf(request),
    headerKey: request.headers.get('idempotency-key'),
  });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
