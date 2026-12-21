import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { environmentCreateVerifier } from '@/server/adapters/session/verifier-jwks';
import { requestGetUser } from '@/server/use-cases/request-get-user';
import type { VerifierSession } from '@/server/ports/verifier-session';
import { decideAccess } from '@/server/session/decide-access';

/**
 * Next 16: `proxy.ts` substitui `middleware.ts` e roda no runtime Node.
 * Without a valid session, pages go to /login and the API answers 401. Fine-grained authorization is always RLS's.
 */
export function createProxy(getVerifier: () => VerifierSession) {
  return async function proxy(request: NextRequest): Promise<NextResponse> {
    const path = request.nextUrl.pathname;
    const cookies = Object.fromEntries(request.cookies.getAll().map((c) => [c.name, c.value]));
    const claims = await requestGetUser(
      { authorization: request.headers.get('authorization'), cookies },
      getVerifier(),
    );
    switch (decideAccess(path, claims !== null)) {
      case 'release':
        return NextResponse.next();
      case 'deny_401':
        return NextResponse.json({ error: 'session_invalid' }, { status: 401 });
      case 'redirect_login':
        return NextResponse.redirect(new URL('/login', request.url));
    }
  };
}

let verifier: VerifierSession | undefined;
export const proxy = createProxy(() => (verifier ??= environmentCreateVerifier()));

export const config = { matcher: ['/((?!_next/static|_next/image).*)'] };
