import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { criarConexao } from '@/server/adaptadores/db/conexao';
import type { ConexaoDb } from '@/server/adaptadores/db/conexao';
import { todasAsTabelas } from '@/server/adaptadores/db/schema';

let admin: ConexaoDb;
beforeAll(() => {
  admin = criarConexao(process.env['DATABASE_URL_TESTE'] as string, 2);
});
afterAll(async () => {
  await admin.end();
});

// Tipo do Drizzle → data_type do information_schema.
const TIPO_DO_BANCO: Readonly<Record<string, string>> = {
  uuid: 'uuid', text: 'text', boolean: 'boolean', integer: 'integer', date: 'date', jsonb: 'jsonb', bigint: 'bigint',
  timestamp: 'timestamp with time zone',
};

function tipoEsperado(sqlType: string): string {
  if (sqlType.endsWith('[]')) return 'ARRAY';
  if (sqlType.startsWith('timestamp')) return TIPO_DO_BANCO['timestamp'] as string;
  return TIPO_DO_BANCO[sqlType] ?? 'USER-DEFINED';
}

describe('schema.ts confere com o banco migrado', () => {
  it('toda tabela do banco em app está no schema.ts, e vice-versa', async () => {
    const tabelas = await admin<{ table_name: string }[]>`select table_name from information_schema.tables where table_schema = 'app' and table_type = 'BASE TABLE'`;
    expect(tabelas.map((t) => t.table_name).sort()).toEqual(Object.keys(todasAsTabelas).sort());
  });

  for (const [nome, tabela] of Object.entries(todasAsTabelas)) {
    it(`${nome}: colunas, tipos e nulidade batem`, async () => {
      const cfg = getTableConfig(tabela);
      const noBanco = await admin<{ column_name: string; data_type: string; is_nullable: string }[]>`
        select column_name, data_type, is_nullable from information_schema.columns
         where table_schema = 'app' and table_name = ${nome} order by column_name`;
      const doBanco = Object.fromEntries(noBanco.map((c) => [c.column_name, c]));
      const doDrizzle = Object.fromEntries(cfg.columns.map((c) => [c.name, c]));
      expect(Object.keys(doDrizzle).sort()).toEqual(Object.keys(doBanco).sort());
      for (const [coluna, definicao] of Object.entries(doDrizzle)) {
        const real = doBanco[coluna];
        expect(tipoEsperado(definicao.getSQLType()), `${nome}.${coluna}: tipo`).toBe(real?.data_type);
        // PKs e colunas com default NOT NULL no banco precisam ser notNull no schema; o inverso é erro.
        const obrigatoriaNoBanco = real?.is_nullable === 'NO';
        expect(definicao.notNull || definicao.primary, `${nome}.${coluna}: nulidade`).toBe(obrigatoriaNoBanco);
      }
    });
  }
});
