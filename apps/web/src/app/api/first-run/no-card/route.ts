import { NextResponse } from 'next/server';
import { handlerDependencies } from '@/server/composition';
import { credentialsOf } from '@/server/http/credentials';
import { NO_CARD_COOKIE, NO_CARD_MAX_AGE, chooseNoCard } from '@/server/use-cases/first-run/choose-no-card';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  const r = await chooseNoCard(handlerDependencies(), credentialsOf(request));
  const response = NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
  if (r.choice !== null) {
    response.cookies.set(NO_CARD_COOKIE, r.choice, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: NO_CARD_MAX_AGE });
  }
  return response;
}
