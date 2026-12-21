import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { JWTPayload, JWTVerifyGetKey } from 'jose';
import type { UserClaims } from '../../ports/db-transaction-executor';
import { InvalidSession } from '../../ports/session-verifier';
import type { SessionVerifier } from '../../ports/session-verifier';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AUDIENCE = 'authenticated';

/** Accepts only what the app understands: role `authenticated` and a UUID `sub`. Nothing else from the payload is passed on. */
function toClaims(payload: JWTPayload): UserClaims {
  const sub = payload.sub;
  if (typeof sub !== 'string' || !UUID.test(sub) || payload['role'] !== 'authenticated') throw new InvalidSession();
  const email = payload['email'];
  return { sub, role: 'authenticated', ...(typeof email === 'string' ? { email } : {}) };
}

/** Projects with asymmetric keys (ES256/RS256): the project's public JWKS. The token is never logged. */
export class JwksVerifier implements SessionVerifier {
  constructor(private readonly config: { jwks: JWTVerifyGetKey; issuer: string }) {}

  static url(projectUrl: string): JwksVerifier {
    const base = projectUrl.replace(/\/$/, '');
    return new JwksVerifier({
      jwks: createRemoteJWKSet(new URL(`${base}/auth/v1/.well-known/jwks.json`)),
      issuer: `${base}/auth/v1`,
    });
  }

  async verify(token: string): Promise<UserClaims> {
    try {
      const { payload } = await jwtVerify(token, this.config.jwks, { audience: AUDIENCE, issuer: this.config.issuer });
      return toClaims(payload);
    } catch {
      throw new InvalidSession();
    }
  }
}

/** Documented fallback: projects with a shared secret (HS256), secret coming from the environment. */
export class Hs256SecretVerifier implements SessionVerifier {
  private readonly key: Uint8Array;

  constructor(private readonly config: { secret: string; issuer: string }) {
    this.key = new TextEncoder().encode(config.secret);
  }

  async verify(token: string): Promise<UserClaims> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        audience: AUDIENCE, issuer: this.config.issuer, algorithms: ['HS256'],
      });
      return toClaims(payload);
    } catch {
      throw new InvalidSession();
    }
  }
}

/** Picks the verifier from the environment: HS256 secret if set; otherwise the project's JWKS. */
export function createEnvironmentVerifier(env: Record<string, string | undefined> = process.env): SessionVerifier {
  const url = env['NEXT_PUBLIC_SUPABASE_URL'];
  if (!url) throw new Error('NEXT_PUBLIC_SUPABASE_URL is not set');
  const secret = env['SUPABASE_JWT_SECRET'];
  if (secret) return new Hs256SecretVerifier({ secret, issuer: `${url.replace(/\/$/, '')}/auth/v1` });
  return JwksVerifier.url(url);
}
