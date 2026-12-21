import { NextResponse } from 'next/server';
import { handleDeletion } from '@/server/use-cases/account/gate-account';
import { gateDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { deletionDependencies } from '@/server/privileged/composition-deletion';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleDeletion({ deletion: deletionDependencies(), verifier: gateDependencies().verifier }, { body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
