import { NextResponse } from 'next/server';
import { handleDeletion } from '@/server/use-cases/profile/account-handler';
import { handlerDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { NO_CARD_COOKIE } from '@/server/use-cases/first-run/choose-no-card';
import { deletionDependencies } from '@/server/privileged/deletion-composition';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleDeletion({ deletion: deletionDependencies(), verifier: handlerDependencies().verifier }, { body, credentials: credentialsOf(request) });
  const response = NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
  if (r.status < 300) response.cookies.delete(NO_CARD_COOKIE);
  return response;
}
