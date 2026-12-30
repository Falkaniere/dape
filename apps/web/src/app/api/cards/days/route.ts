import { NextResponse } from 'next/server';
import { cardDaysDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { handleCorrectCardDays } from '@/server/use-cases/registry/correct-card-days';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const r = await handleCorrectCardDays(cardDaysDependencies(), { body, credentials: credentialsOf(request) });
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
