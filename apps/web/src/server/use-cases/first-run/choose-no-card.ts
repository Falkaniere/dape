import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import type { UserClaims } from '../../ports/db-transaction-executor';
import type { SessionVerifier } from '../../ports/session-verifier';

/**
 * "Não uso cartão de crédito" is a preference of the screens, not a record: it lives in a cookie of the server.
 * Lost, the app only asks for the card again. A registered card always counts more than it.
 */
export const NO_CARD_COOKIE = 'dape-no-card';
export const NO_CARD_MAX_AGE = 60 * 60 * 24 * 400;

/** `choice` is what to keep in the cookie: whose choice it is. */
export async function chooseNoCard(dep: { verifier: SessionVerifier }, credentials: RequestCredentials): Promise<ResponseHttp & { choice: string | null }> {
  const claims = await getRequestUser(credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } }, choice: null };
  return { status: 200, body: { ok: true }, choice: claims.sub };
}

/** On a shared browser, the choice of one user says nothing about another. */
export function declaredNoCard(cookie: string | undefined, claims: Pick<UserClaims, 'sub'>): boolean {
  return cookie === claims.sub;
}
