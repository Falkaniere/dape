import type { UserClaims, DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { TransactionCsvRow, ExportRepository } from '../../ports/export-repository';
import type { Clock } from '../../ports/clock';

export interface ExportDependencies {
  executor: DbTransactionExecutor;
  exportValue: ExportRepository;
  clock: Pick<Clock, 'now'>;
}

/** JSON with all of the user's tables, generated in chunks (one table at a time) without writing a file. */
export async function* exportJson(dep: ExportDependencies, claims: UserClaims): AsyncGenerator<string> {
  const tables = await dep.executor.withUserDbTransaction(claims, (tx) => dep.exportValue.userTables(tx));
  yield `{"exported_at":${JSON.stringify(dep.clock.now().toISOString())},"tables":{`;
  let first = true;
  for (const table of tables) {
    const lines = await dep.executor.withUserDbTransaction(claims, (tx) => dep.exportValue.lines(tx, table));
    yield `${first ? '' : ','}${JSON.stringify(table)}:${JSON.stringify(lines)}`;
    first = false;
  }
  yield '}}';
}

const COLUMNS_CSV = ['id', 'type', 'date', 'description', 'category', 'amount_cents', 'total_amount_cents', 'installments', 'source', 'undone_at'] as const;

/** Safe CSV cell: quotes escaped and spreadsheet formulas ("=", "+", "-", "@") neutralized. */
export function celulaCsv(amount: string | number | null): string {
  if (amount === null) return '';
  let text = String(amount);
  if (/^[=+\-@\t\r]/.test(text) && typeof amount === 'string') text = `'${text}`;
  return /[",\n\r;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function lineCsv(l: TransactionCsvRow): string {
  return COLUMNS_CSV.map((c) => celulaCsv(l[c])).join(',');
}

export async function* exportTransactionsCsv(dep: ExportDependencies, claims: UserClaims): AsyncGenerator<string> {
  const transactions = await dep.executor.withUserDbTransaction(claims, (tx) => dep.exportValue.transactionsForCsv(tx));
  yield `${COLUMNS_CSV.join(',')}\n`;
  for (const l of transactions) yield `${lineCsv(l)}\n`;
}
