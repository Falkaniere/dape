import { createServerClient } from '@supabase/ssr';
import type { SessionRefresh, SessionRefresher } from '../../ports/session-refresher';

interface Config {
  url: string;
  publicKey: string;
  find?: typeof fetch;
}

/** Uses the public key only: the refresh token in the user's own cookie is the credential. Nothing is logged. */
export class SupabaseSessionRefresher implements SessionRefresher {
  constructor(private readonly config: Config) {}

  async refresh(cookies: Readonly<Record<string, string>>): Promise<SessionRefresh> {
    const result: SessionRefresh = { cookies: [], headers: {} };
    const client = createServerClient(this.config.url, this.config.publicKey, {
      ...(this.config.find && { global: { fetch: this.config.find } }),
      cookies: {
        getAll: () => Object.entries(cookies).map(([name, value]) => ({ name, value })),
        setAll: (changed, headers) => {
          result.cookies.push(...changed.map(({ name, value, options }) => ({ name, value, options: { ...options } })));
          Object.assign(result.headers, headers);
        },
      },
    });
    await client.auth.getSession(); // Renews it when it has expired, and writes what changed to `setAll`.
    return result;
  }
}

export function createEnvironmentRefresher(env: Record<string, string | undefined> = process.env): SessionRefresher {
  const url = env['NEXT_PUBLIC_SUPABASE_URL'];
  const publicKey = env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !publicKey) throw new Error('NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set');
  return new SupabaseSessionRefresher({ url, publicKey });
}
