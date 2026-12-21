import type { Tx } from '../../ports/executor-transactional';
import type { EntryLineForCsv, LineExported, RepositoryExport } from '../../ports/repository-export';
import { sqlOf } from './with-user-transaction';

export class RepositoryExportSql implements RepositoryExport {
  async userTables(tx: Tx): Promise<string[]> {
    const lines = await sqlOf(tx)<{ table_name: string }[]>`
      select distinct c.table_name as table_name from information_schema.columns c
      join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
      where c.table_schema = 'app' and c.column_name = 'user_id' order by 1`;
    return lines.map((l) => l.table_name);
  }

  async lines(tx: Tx, tableName: string): Promise<LineExported[]> {
    const sql = sqlOf(tx);
    // Only names the catalog itself returned; the identifier is escaped by the driver.
    const allowed = await this.userTables(tx);
    if (!allowed.includes(tableName)) throw new Error('table outside the export');
    const lines = await sql<LineExported[]>`select * from app.${sql(tableName)}`;
    return lines.map((l) => JSON.parse(JSON.stringify(l, (_k, v: unknown) => (typeof v === 'bigint' ? Number(v) : v))) as LineExported);
  }

  async entriesForCsv(tx: Tx): Promise<EntryLineForCsv[]> {
    const lines = await sqlOf(tx)<{
      id: string; type: string; date: string; description: string; category: string | null; value_cents: string; value_total_cents: string;
      installments: number; source: string; undone_at: string | null;
    }[]>`
      select id, type::text as type, date::text as date, description, category, value_cents::text as value_cents,
             value_total_cents::text as value_total_cents, installments, source::text as source, undone_at::text as undone_at
      from app.entries order by date, created_at, id`;
    return lines.map((l) => ({ ...l, value_cents: Number(l.value_cents), value_total_cents: Number(l.value_total_cents) }));
  }
}
