import type { ClaimsUser, ExecutorTransactional } from '../../ports/executor-transactional';
import type { EntryLineForCsv, RepositoryExport } from '../../ports/repository-export';
import type { Clock } from '../../ports/clock';

export interface ExportDependencies {
  executor: ExecutorTransactional;
  exportValue: RepositoryExport;
  clock: Pick<Clock, 'now'>;
}

/** JSON with all of the user's tables, generated in chunks (one table at a time) and without writing a file. */
export async function* exportJson(dep: ExportDependencies, claims: ClaimsUser): AsyncGenerator<string> {
  const tables = await dep.executor.withUserTransaction(claims, (tx) => dep.exportValue.userTables(tx));
  yield `{"exported_at":${JSON.stringify(dep.clock.now().toISOString())},"tables":{`;
  let first = true;
  for (const tableName of tables) {
    const lines = await dep.executor.withUserTransaction(claims, (tx) => dep.exportValue.lines(tx, tableName));
    yield `${first ? '' : ','}${JSON.stringify(tableName)}:${JSON.stringify(lines)}`;
    first = false;
  }
  yield '}}';
}

const CSV_COLUMNS = ['id', 'type', 'date', 'description', 'category', 'value_cents', 'value_total_cents', 'installments', 'source', 'undone_at'] as const;

/** Safe CSV cell: escaped quotes and spreadsheet formulas ("=", "+", "-", "@") neutralized. */
export function cellCsv(value: string | number | null): string {
  if (value === null) return '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text) && typeof value === 'string') text = `'${text}`;
  return /[",\n\r;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function lineCsv(l: EntryLineForCsv): string {
  return CSV_COLUMNS.map((c) => cellCsv(l[c])).join(',');
}

export async function* entriesExportCsv(dep: ExportDependencies, claims: ClaimsUser): AsyncGenerator<string> {
  const entries = await dep.executor.withUserTransaction(claims, (tx) => dep.exportValue.entriesForCsv(tx));
  yield `${CSV_COLUMNS.join(',')}\n`;
  for (const l of entries) yield `${lineCsv(l)}\n`;
}
