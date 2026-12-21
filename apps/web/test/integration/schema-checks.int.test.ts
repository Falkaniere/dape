import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { allTables } from '@/server/adapters/db/schema';

let admin: ConnectionDb;
beforeAll(() => {
  admin = createConnection(process.env['DATABASE_URL_TEST'] as string, 2);
});
afterAll(async () => {
  await admin.end();
});

// Drizzle type → information_schema data_type.
const BANK_TYPE: Readonly<Record<string, string>> = {
  uuid: 'uuid', text: 'text', boolean: 'boolean', integer: 'integer', date: 'date', jsonb: 'jsonb', bigint: 'bigint',
  timestamp: 'timestamp with time zone',
};

function typeExpected(sqlType: string): string {
  if (sqlType.endsWith('[]')) return 'ARRAY';
  if (sqlType.startsWith('timestamp')) return BANK_TYPE['timestamp'] as string;
  return BANK_TYPE[sqlType] ?? 'USER-DEFINED';
}

describe('schema.ts matches the migrated database', () => {
  it('every database table in app is in schema.ts, and vice versa', async () => {
    const tables = await admin<{ table_name: string }[]>`select table_name from information_schema.tables where table_schema = 'app' and table_type = 'BASE TABLE'`;
    expect(tables.map((t) => t.table_name).sort()).toEqual(Object.keys(allTables).sort());
  });

  for (const [name, tableName] of Object.entries(allTables)) {
    it(`${name}: colunas, tipos e nulidade batem`, async () => {
      const cfg = getTableConfig(tableName);
      const inBank = await admin<{ column_name: string; data_type: string; is_nullable: string }[]>`
        select column_name, data_type, is_nullable from information_schema.columns
         where table_schema = 'app' and table_name = ${name} order by column_name`;
      const bank = Object.fromEntries(inBank.map((c) => [c.column_name, c]));
      const drizzle = Object.fromEntries(cfg.columns.map((c) => [c.name, c]));
      expect(Object.keys(drizzle).sort()).toEqual(Object.keys(bank).sort());
      for (const [column, definition] of Object.entries(drizzle)) {
        const real = bank[column];
        expect(typeExpected(definition.getSQLType()), `${name}.${column}: tipo`).toBe(real?.data_type);
        // PKs and columns with a NOT NULL default in the database must be notNull in the schema; the reverse is an error.
        const requiredInBank = real?.is_nullable === 'NO';
        expect(definition.notNull || definition.primary, `${name}.${column}: nulidade`).toBe(requiredInBank);
      }
    });
  }
});
