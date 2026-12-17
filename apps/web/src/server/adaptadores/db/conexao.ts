import postgres from 'postgres';
import type { Sql } from 'postgres';

export type ConexaoDb = Sql;

/**
 * Conexão postgres.js. `prepare: false` é obrigatório atrás do Supavisor em modo transação.
 * A URL vem do ambiente (DATABASE_URL); nunca é logada.
 */
export function criarConexao(url: string, max = 10): ConexaoDb {
  return postgres(url, { prepare: false, max, onnotice: () => undefined });
}
