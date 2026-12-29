export type Rows = string[][];

const SEPARATORS = [';', '\t', ','] as const;

/** UTF-8, or the old Windows encoding that Brazilian banks still export. */
function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** The separator that splits the most rows into the same number of columns. On a tie, `;` wins: with it, the comma is the decimal one. */
function separatorOf(text: string): string {
  const rows = text.split(/\r?\n/, 50);
  const count = (separator: string): number => {
    const bySize = new Map<number, number>();
    for (const row of rows) {
      const size = row.split(separator).length;
      if (size > 1) bySize.set(size, (bySize.get(size) ?? 0) + 1);
    }
    return Math.max(0, ...bySize.values());
  };
  return [...SEPARATORS].sort((a, b) => count(b) - count(a))[0] as string;
}

export function readCsv(bytes: Uint8Array): Rows {
  const text = decode(bytes);
  const separator = separatorOf(text);
  const rows: Rows = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = (): void => {
    row.push(cell);
    cell = '';
  };
  const endRow = (): void => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === separator) endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  // Everything after a quote that never closes would be lost inside one cell.
  if (quoted) throw new Error('Unbalanced quote');
  if (cell !== '' || row.length > 0) endRow();
  return rows;
}

/** Text in columns: a file without a signature can only be recognized by what is in it. */
export function isCsv(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false;
  const text = decode(bytes).trimStart();
  if (text.startsWith('<') || text.startsWith('{') || text.startsWith('%')) return false;
  const separator = separatorOf(text);
  return text.split(/\r?\n/, 50).filter((l) => l.includes(separator)).length >= 2;
}
