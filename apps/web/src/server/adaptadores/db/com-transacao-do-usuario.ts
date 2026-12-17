import { drizzle } from 'drizzle-orm/postgres-js';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import type { Sql, TransactionSql } from 'postgres';
import type { ClaimsUsuario, ExecutorTransacional, OpcoesTransacao, Tx } from '../../portas/executor-transacional';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Serializa as claims que o Postgres lê em `auth.uid()`. O `sub` precisa ser UUID. */
export function claimsDoUsuario(claims: ClaimsUsuario): string {
  if (!UUID.test(claims.sub)) throw new Error('claims.sub inválido');
  return JSON.stringify({ sub: claims.sub, ...(claims.email === undefined ? {} : { email: claims.email }), role: claims.role });
}

/** O adaptador (e só ele) enxerga o cliente por trás da transação opaca. */
export function sqlDe(tx: Tx): TransactionSql {
  return tx as unknown as TransactionSql;
}

/** Cliente Drizzle sobre a transação do usuário (TransactionSql é um Sql para fins do Drizzle). */
export function drizzleDe(tx: Tx): PostgresJsDatabase {
  return drizzle(sqlDe(tx) as unknown as Sql);
}

export class ExecutorTransacionalPostgres implements ExecutorTransacional {
  constructor(private readonly conexao: Sql) {}

  async comTransacaoDoUsuario<T>(claims: ClaimsUsuario, fn: (tx: Tx) => Promise<T>, opcoes: OpcoesTransacao = {}): Promise<T> {
    const claimsJson = claimsDoUsuario(claims);
    const resultado = await this.conexao.begin(async (sql) => {
      await sql`set local role authenticated`;
      await sql`select set_config('request.jwt.claims', ${claimsJson}, true)`;
      if (opcoes.escrita) await sql`select app.travar_usuario()`;
      // O Drizzle lê `client.options` (parsers de data como string); a transação do postgres.js não o expõe.
      Object.assign(sql, { options: this.conexao.options });
      return fn(sql as unknown as Tx);
    });
    return resultado as T;
  }
}
