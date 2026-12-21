import type { ClaimsUser } from '../ports/executor-transactional';
import type { VerifierSession } from '../ports/verifier-session';

export interface RequestCredentials {
  authorization: string | null;
  cookies: Readonly<Record<string, string>>;
}

const SUPABASE_COOKIE = /^sb-.+-auth-token(?:\.(\d+))?$/;

function decodeCookie(gross: string): string | null {
  try {
    const text = gross.startsWith('base64-') ? Buffer.from(gross.slice('base64-'.length), 'base64url').toString('utf8') : gross;
    const token = (JSON.parse(text) as { access_token?: unknown }).access_token;
    return typeof token === 'string' && token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

/** Token from the `Authorization: Bearer` header or from the Supabase session cookie (including split into .0, .1…). */
export function requestExtractToken(c: RequestCredentials): string | null {
  const bearer = /^Bearer\s+(\S+)$/i.exec(c.authorization ?? '');
  if (bearer?.[1]) return bearer[1];

  const pieces = Object.entries(c.cookies)
    .flatMap(([name, value]) => {
      const m = SUPABASE_COOKIE.exec(name);
      return m ? [{ name: name.replace(/\.\d+$/, ''), order: Number(m[1] ?? 0), value }] : [];
    })
    .sort((a, b) => a.order - b.order);
  const first = pieces[0];
  if (!first) return null;
  const gross = pieces.filter((p) => p.name === first.name).map((p) => p.value).join('');
  return decodeCookie(gross);
}

/** The `user_id` comes only from here (verified session). Any failure returns null: a user is never assumed. */
export async function requestGetUser(
  credentials: RequestCredentials,
  verifier: VerifierSession,
): Promise<ClaimsUser | null> {
  const token = requestExtractToken(credentials);
  if (token === null) return null;
  try {
    return await verifier.verify(token);
  } catch {
    return null;
  }
}
