import type { UserClaims } from '../ports/db-transaction-executor';
import type { SessionVerifier } from '../ports/session-verifier';

export interface RequestCredentials {
  authorization: string | null;
  cookies: Readonly<Record<string, string>>;
}

const COOKIE_SUPABASE = /^sb-.+-auth-token(?:\.(\d+))?$/;

function decodificarCookie(raw: string): string | null {
  try {
    const text = raw.startsWith('base64-') ? Buffer.from(raw.slice('base64-'.length), 'base64url').toString('utf8') : raw;
    const token = (JSON.parse(text) as { access_token?: unknown }).access_token;
    return typeof token === 'string' && token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

/** Token from the `Authorization: Bearer` header or from the Supabase session cookie (including the split .0, .1… form). */
export function extractTokenRequest(c: RequestCredentials): string | null {
  const bearer = /^Bearer\s+(\S+)$/i.exec(c.authorization ?? '');
  if (bearer?.[1]) return bearer[1];

  const chunks = Object.entries(c.cookies)
    .flatMap(([name, amount]) => {
      const m = COOKIE_SUPABASE.exec(name);
      return m ? [{ name: name.replace(/\.\d+$/, ''), order: Number(m[1] ?? 0), amount }] : [];
    })
    .sort((a, b) => a.order - b.order);
  const first = chunks[0];
  if (!first) return null;
  const raw = chunks.filter((p) => p.name === first.name).map((p) => p.amount).join('');
  return decodificarCookie(raw);
}

/** Whether the browser was ever signed in, even if the session has expired since. */
export function hasSessionCookie(cookies: Readonly<Record<string, string>>): boolean {
  return Object.keys(cookies).some((name) => COOKIE_SUPABASE.test(name));
}

/** The `user_id` comes only from here (verified session). Any failure returns null: a user is never assumed. */
export async function getRequestUser(
  credentials: RequestCredentials,
  verifier: SessionVerifier,
): Promise<UserClaims | null> {
  const token = extractTokenRequest(credentials);
  if (token === null) return null;
  try {
    return await verifier.verify(token);
  } catch {
    return null;
  }
}
