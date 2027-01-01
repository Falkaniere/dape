import { drizzle } from 'drizzle-orm/postgres-js';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import type { Sql, TransactionSql } from 'postgres';
import type { UserClaims, DbTransactionExecutor, DbTransactionOptions, Tx, VisitorDbTransactionExecutor } from '../../ports/db-transaction-executor';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Serializes the claims Postgres reads in `auth.uid()`. The `sub` must be a UUID. */
export function claimsUser(claims: UserClaims): string {
  if (!UUID.test(claims.sub)) throw new Error('invalid claims.sub');
  return JSON.stringify({ sub: claims.sub, ...(claims.email === undefined ? {} : { email: claims.email }), role: claims.role });
}

/** The adapter (and only it) sees the client behind the opaque transaction. */
export function sqlOf(tx: Tx): TransactionSql {
  return tx as unknown as TransactionSql;
}

/** Drizzle client over the user's transaction (TransactionSql is a Sql for Drizzle's purposes). */
export function drizzleOf(tx: Tx): PostgresJsDatabase {
  return drizzle(sqlOf(tx) as unknown as Sql);
}

export class PostgresDbTransactionExecutor implements DbTransactionExecutor, VisitorDbTransactionExecutor {
  constructor(private readonly connection: Sql) {}

  async withUserDbTransaction<T>(claims: UserClaims, fn: (tx: Tx) => Promise<T>, options: DbTransactionOptions = {}): Promise<T> {
    const claimsJson = claimsUser(claims);
    const result = await this.connection.begin(async (sql) => {
      await sql`set local role authenticated`;
      await sql`select set_config('request.jwt.claims', ${claimsJson}, true)`;
      if (options.write) await sql`select app.lock_user()`;
      // Drizzle reads `client.options` (date parsers as strings); the postgres.js transaction does not expose it.
      Object.assign(sql, { options: this.connection.options });
      return fn(sql as unknown as Tx);
    });
    return result as T;
  }
  async withVisitorDbTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    const result = await this.connection.begin(async (sql) => {
      await sql`set local role authenticated`;
      await sql`select set_config('request.jwt.claims', '', true)`;
      return fn(sql as unknown as Tx);
    });
    return result as T;
  }
}
