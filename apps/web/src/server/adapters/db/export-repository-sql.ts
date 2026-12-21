import type { Tx } from '../../ports/db-transaction-executor';
import type { TransactionCsvRow, ExportedLine, ExportRepository } from '../../ports/export-repository';
import { sqlOf } from './with-user-db-transaction';

export class ExportRepositorySql implements ExportRepository {
  async userTables(tx: Tx): Promise<string[]> {
    const lines = await sqlOf(tx)<{ table: string }[]>`
      select distinct c.table_name as table from information_schema.columns c
      join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
      where c.table_schema = 'app' and c.column_name = 'user_id' order by 1`;
    return lines.map((l) => l.table);
  }

  async lines(tx: Tx, table: string): Promise<ExportedLine[]> {
    const sql = sqlOf(tx);
    // Only names the catalog itself returned; the identifier is escaped by the driver.
    const allowed = await this.userTables(tx);
    if (!allowed.includes(table)) throw new Error('table outside the export');
    const lines = await sql<ExportedLine[]>`select * from app.${sql(table)}`;
    return lines.map((l) => JSON.parse(JSON.stringify(l, (_k, v: unknown) => (typeof v === 'bigint' ? Number(v) : v))) as ExportedLine);
  }

  async transactionsForCsv(tx: Tx): Promise<TransactionCsvRow[]> {
    const lines = await sqlOf(tx)<{
      id: string; type: string; date: string; description: string; category: string | null; amount_cents: string; total_amount_cents: string;
      installments: number; source: string; undone_at: string | null;
    }[]>`
      select id, type::text as type, date::text as date, description, category, amount_cents::text as amount_cents,
             total_amount_cents::text as total_amount_cents, installments, source::text as source, undone_at::text as undone_at
      from app.transactions order by date, created_at, id`;
    return lines.map((l) => ({ ...l, amount_cents: Number(l.amount_cents), total_amount_cents: Number(l.total_amount_cents) }));
  }
}
