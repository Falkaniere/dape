import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { JWTPayload, JWTVerifyGetKey } from 'jose';
import type { ClaimsUser } from '../../ports/executor-transactional';
import { SessionInvalid } from '../../ports/verifier-session';
import type { VerifierSession } from '../../ports/verifier-session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const Audience = 'authenticated';

/** Only accepts what the app understands: role `authenticated` and UUID `sub`. Nothing else in the payload is passed on. */
function forClaims(payload: JWTPayload): ClaimsUser {
  const sub = payload.sub;
  if (typeof sub !== 'string' || !UUID.test(sub) || payload['role'] !== 'authenticated') throw new SessionInvalid();
  const email = payload['email'];
  return { sub, role: 'authenticated', ...(typeof email === 'string' ? { email } : {}) };
}

/** Projects with asymmetric keys (ES256/RS256): the project's public JWKS. The token is never logged. */
export class VerifierJwks implements VerifierSession {
  constructor(private readonly config: { jwks: JWTVerifyGetKey; issuer: string }) {}

  static url(projectUrl: string): VerifierJwks {
    const base = projectUrl.replace(/\/$/, '');
    return new VerifierJwks({
      jwks: createRemoteJWKSet(new URL(`${base}/auth/v1/.well-known/jwks.json`)),
      issuer: `${base}/auth/v1`,
    });
  }

  async verify(token: string): Promise<ClaimsUser> {
    try {
      const { payload } = await jwtVerify(token, this.config.jwks, { audience: Audience, issuer: this.config.issuer });
      return forClaims(payload);
    } catch {
      throw new SessionInvalid();
    }
  }
}

/** Documented fallback: projects with a shared secret (HS256), secret coming from the environment. */
export class VerifierSecretHs256 implements VerifierSession {
  private readonly key: Uint8Array;

  constructor(private readonly config: { secret: string; issuer: string }) {
    this.key = new TextEncoder().encode(config.secret);
  }

  async verify(token: string): Promise<ClaimsUser> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        audience: Audience, issuer: this.config.issuer, algorithms: ['HS256'],
      });
      return forClaims(payload);
    } catch {
      throw new SessionInvalid();
    }
  }
}

/** Picks the verifier from the environment: HS256 secret if set; otherwise the project's JWKS. */
export function environmentCreateVerifier(env: Record<string, string | undefined> = process.env): VerifierSession {
  const url = env['NEXT_PUBLIC_SUPABASE_URL'];
  if (!url) throw new Error('NEXT_PUBLIC_SUPABASE_URL is not set');
  const secret = env['SUPABASE_JWT_SECRET'];
  if (secret) return new VerifierSecretHs256({ secret, issuer: `${url.replace(/\/$/, '')}/auth/v1` });
  return VerifierJwks.url(url);
}
