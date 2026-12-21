import postgres from 'postgres';
import type { Sql } from 'postgres';

export type DbConnection = Sql;

/**
 * postgres.js connection. `prepare: false` is mandatory behind Supavisor in transaction mode.
 * The URL comes from the environment (DATABASE_URL); it is never logged.
 */
export function createConnection(url: string, max = 10): DbConnection {
  return postgres(url, { prepare: false, max, onnotice: () => undefined });
}
