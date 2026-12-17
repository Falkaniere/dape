import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { JWTPayload, JWTVerifyGetKey } from 'jose';
import type { ClaimsUsuario } from '../../portas/executor-transacional';
import { SessaoInvalida } from '../../portas/verificador-sessao';
import type { VerificadorSessao } from '../../portas/verificador-sessao';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AUDIENCIA = 'authenticated';

/** Só aceita o que o app entende: role `authenticated` e `sub` UUID. Nada do payload além disso é repassado. */
function paraClaims(payload: JWTPayload): ClaimsUsuario {
  const sub = payload.sub;
  if (typeof sub !== 'string' || !UUID.test(sub) || payload['role'] !== 'authenticated') throw new SessaoInvalida();
  const email = payload['email'];
  return { sub, role: 'authenticated', ...(typeof email === 'string' ? { email } : {}) };
}

/** Projetos com chaves assimétricas (ES256/RS256): JWKS público do projeto. O token nunca é logado. */
export class VerificadorJwks implements VerificadorSessao {
  constructor(private readonly config: { jwks: JWTVerifyGetKey; issuer: string }) {}

  static deUrl(urlDoProjeto: string): VerificadorJwks {
    const base = urlDoProjeto.replace(/\/$/, '');
    return new VerificadorJwks({
      jwks: createRemoteJWKSet(new URL(`${base}/auth/v1/.well-known/jwks.json`)),
      issuer: `${base}/auth/v1`,
    });
  }

  async verificar(token: string): Promise<ClaimsUsuario> {
    try {
      const { payload } = await jwtVerify(token, this.config.jwks, { audience: AUDIENCIA, issuer: this.config.issuer });
      return paraClaims(payload);
    } catch {
      throw new SessaoInvalida();
    }
  }
}

/** Fallback documentado: projetos com segredo compartilhado (HS256), segredo vindo do ambiente. */
export class VerificadorSegredoHs256 implements VerificadorSessao {
  private readonly chave: Uint8Array;

  constructor(private readonly config: { segredo: string; issuer: string }) {
    this.chave = new TextEncoder().encode(config.segredo);
  }

  async verificar(token: string): Promise<ClaimsUsuario> {
    try {
      const { payload } = await jwtVerify(token, this.chave, {
        audience: AUDIENCIA, issuer: this.config.issuer, algorithms: ['HS256'],
      });
      return paraClaims(payload);
    } catch {
      throw new SessaoInvalida();
    }
  }
}

/** Escolhe o verificador pelo ambiente: segredo HS256 se definido; senão JWKS do projeto. */
export function criarVerificadorDoAmbiente(env: Record<string, string | undefined> = process.env): VerificadorSessao {
  const url = env['NEXT_PUBLIC_SUPABASE_URL'];
  if (!url) throw new Error('NEXT_PUBLIC_SUPABASE_URL não definida');
  const segredo = env['SUPABASE_JWT_SECRET'];
  if (segredo) return new VerificadorSegredoHs256({ segredo, issuer: `${url.replace(/\/$/, '')}/auth/v1` });
  return VerificadorJwks.deUrl(url);
}
