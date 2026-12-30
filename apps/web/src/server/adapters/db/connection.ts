import postgres from 'postgres';
import type { Sql } from 'postgres';

export type DbConnection = Sql;

type SslMode = 'require' | 'verify-full';

/** The only host of the URL is the machine itself. The last `@` ends the password, as postgres.js reads it. */
const LOCAL_HOST = /^\w+:\/\/(?:[^/?]*@)?(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?]|$)/i;
const OTHER_HOST = /[?&]host=/i;

/**
 * Financial data never crosses the network in plain text: postgres.js does not encrypt unless told to. `undefined` only for a
 * database on the machine itself (development and tests). A URL that asks to check the certificate gets the full check.
 * Read by pattern, not with `new URL`: it refuses passwords postgres.js accepts, and its error carries the whole URL.
 */
function requiredSsl(url: string): SslMode | undefined {
  const mode = [...url.matchAll(/[?&]sslmode=([^&]*)/g)].at(-1)?.[1];
  if (mode === 'verify-ca' || mode === 'verify-full') return 'verify-full';
  return LOCAL_HOST.test(url) && !OTHER_HOST.test(url) ? undefined : 'require';
}

/**
 * postgres.js connection. `prepare: false` is mandatory behind Supavisor in transaction mode.
 * The URL comes from the environment (DATABASE_URL); it is never logged.
 */
export function createConnection(url: string, max = 10): DbConnection {
  return postgres(url, { prepare: false, max, onnotice: () => undefined, ssl: requiredSsl(url) });
}
