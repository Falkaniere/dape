import { NextResponse } from 'next/server';
import { handleDeletion } from '@/server/use-cases/profile/account-handler';
import { handlerDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { deletionDependencies } from '@/server/privileged/deletion-composition';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleDeletion({ deletion: deletionDependencies(), verifier: handlerDependencies().verifier }, { body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
