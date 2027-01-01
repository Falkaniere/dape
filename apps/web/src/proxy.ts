import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createEnvironmentVerifier } from '@/server/adapters/session/jwks-verifier';
import { createEnvironmentRefresher } from '@/server/adapters/session/supabase-session-refresher';
import { getRequestUser, hasSessionCookie } from '@/server/use-cases/get-request-user';
import type { SessionRefresh, SessionRefresher } from '@/server/ports/session-refresher';
import type { SessionVerifier } from '@/server/ports/session-verifier';
import { decideAccess } from '@/server/session/decide-access';
import type { AccessDecision } from '@/server/session/decide-access';

const UNCHANGED: SessionRefresh = { cookies: [], headers: {} };
const SESSION_ENDED = { error: { field: 'session', message: 'Sua sessão terminou. Entre de novo para continuar.' } };

function respond(decision: AccessDecision, request: NextRequest): NextResponse {
  switch (decision) {
    case 'release':
      return NextResponse.next({ request: { headers: request.headers } });
    case 'deny_401':
      return NextResponse.json(SESSION_ENDED, { status: 401 });
    case 'redirect_sign_in':
      return NextResponse.redirect(new URL('/sign-in', request.url));
    case 'redirect_onboarding':
      return NextResponse.redirect(new URL('/onboarding', request.url));
  }
}

/**
 * Next 16: `proxy.ts` replaces `middleware.ts` and runs on the Node runtime.
 * Without a valid session, pages go to /sign-in and the API answers 401. Fine-grained authorization is always RLS's job.
 * An expired session is renewed here and nowhere else, so the page and the API behind it only see valid ones.
 */
export function createProxy(getVerifier: () => SessionVerifier, getRefresher: () => SessionRefresher) {
  const cookiesOf = (request: NextRequest) => Object.fromEntries(request.cookies.getAll().map((c) => [c.name, c.value]));
  const isSignedIn = async (request: NextRequest): Promise<boolean> =>
    (await getRequestUser({ authorization: request.headers.get('authorization'), cookies: cookiesOf(request) }, getVerifier())) !== null;

  /** Puts the renewed cookies in the request too: whoever comes next reads them from there. */
  async function renew(request: NextRequest): Promise<SessionRefresh> {
    if (request.headers.has('authorization') || !hasSessionCookie(cookiesOf(request))) return UNCHANGED;
    const refresh = await getRefresher().refresh(cookiesOf(request)).catch(() => UNCHANGED);
    for (const { name, value } of refresh.cookies) request.cookies.set(name, value);
    return refresh;
  }

  return async function proxy(request: NextRequest): Promise<NextResponse> {
    const path = request.nextUrl.pathname;
    const first = decideAccess(path, await isSignedIn(request));
    if (first === 'release') return respond(first, request);
    const { cookies, headers } = await renew(request);
    if (cookies.length === 0) return respond(first, request);
    const response = respond(decideAccess(path, await isSignedIn(request)), request);
    for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
    for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    return response;
  };
}

let verifier: SessionVerifier | undefined;
let refresher: SessionRefresher | undefined;
export const proxy = createProxy(() => (verifier ??= createEnvironmentVerifier()), () => (refresher ??= createEnvironmentRefresher()));

export const config = { matcher: ['/((?!_next/static|_next/image).*)'] };
