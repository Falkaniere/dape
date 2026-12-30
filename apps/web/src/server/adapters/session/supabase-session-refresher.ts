import { createServerClient } from '@supabase/ssr';
import type { SessionRefresh, SessionRefresher } from '../../ports/session-refresher';

interface Config {
  url: string;
  publicKey: string;
  find?: typeof fetch;
  waitMs?: number;
}

/** The library insists for 30 s when the service is down; the person is waiting for a page. */
const WAIT_MS = 6000;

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
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((resolve) => { timer = setTimeout(resolve, this.config.waitMs ?? WAIT_MS); });
    // `getSession` renews it when it has expired, and writes what changed to `setAll`.
    await Promise.race([client.auth.getSession(), limit]).finally(() => clearTimeout(timer));
    return { cookies: [...result.cookies], headers: { ...result.headers } };
  }
}

export function createEnvironmentRefresher(env: Record<string, string | undefined> = process.env): SessionRefresher {
  const url = env['NEXT_PUBLIC_SUPABASE_URL'];
  const publicKey = env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !publicKey) throw new Error('NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set');
  return new SupabaseSessionRefresher({ url, publicKey });
}
