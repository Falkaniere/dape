import postgres from 'postgres';
import type { Sql } from 'postgres';

export type DbConnection = Sql;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
/** Modes that encrypt and also check the certificate: stricter than what the app requires. */
const CHECKED_MODES = new Set(['verify-ca', 'verify-full']);

/**
 * Financial data never crosses the network in plain text: postgres.js does not encrypt unless told to. `undefined` leaves the
 * URL in charge, for a database on the machine itself (development and tests) or a mode that also checks the certificate.
 */
function requiredSsl(url: string): 'require' | undefined {
  const { hostname, searchParams } = new URL(url);
  if (CHECKED_MODES.has(searchParams.get('sslmode') ?? '')) return undefined;
  return LOCAL_HOSTS.has(hostname) && !searchParams.has('host') ? undefined : 'require';
}

/**
 * postgres.js connection. `prepare: false` is mandatory behind Supavisor in transaction mode.
 * The URL comes from the environment (DATABASE_URL); it is never logged.
 */
export function createConnection(url: string, max = 10): DbConnection {
  return postgres(url, { prepare: false, max, onnotice: () => undefined, ssl: requiredSsl(url) });
}
