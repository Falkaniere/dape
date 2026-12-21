import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createEnvironmentVerifier } from '@/server/adapters/session/jwks-verifier';
import { getRequestUser } from '@/server/use-cases/get-request-user';
import type { SessionVerifier } from '@/server/ports/session-verifier';
import { decideAccess } from '@/server/session/decide-access';

/**
 * Next 16: `proxy.ts` replaces `middleware.ts` and runs on the Node runtime.
 * Without a valid session, pages go to /sign-in and the API answers 401. Fine-grained authorization is always RLS's job.
 */
export function createProxy(getVerifier: () => SessionVerifier) {
  return async function proxy(request: NextRequest): Promise<NextResponse> {
    const path = request.nextUrl.pathname;
    const cookies = Object.fromEntries(request.cookies.getAll().map((c) => [c.name, c.value]));
    const claims = await getRequestUser(
      { authorization: request.headers.get('authorization'), cookies },
      getVerifier(),
    );
    switch (decideAccess(path, claims !== null)) {
      case 'release':
        return NextResponse.next();
      case 'deny_401':
        return NextResponse.json({ error: 'invalid_session' }, { status: 401 });
      case 'redirect_sign_in':
        return NextResponse.redirect(new URL('/sign-in', request.url));
    }
  };
}

let verifier: SessionVerifier | undefined;
export const proxy = createProxy(() => (verifier ??= createEnvironmentVerifier()));

export const config = { matcher: ['/((?!_next/static|_next/image).*)'] };
