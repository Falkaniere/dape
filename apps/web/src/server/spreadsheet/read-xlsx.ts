import { strFromU8, unzipSync } from 'fflate';
import type { UnzipFileInfo } from 'fflate';
import type { Rows } from './read-csv';

const SHARED_STRINGS = 'xl/sharedStrings.xml';
const WORKBOOK = 'xl/workbook.xml';
const SHEET = /^xl\/worksheets\/[^/]+\.xml$/;
/** Far above any statement; a small file that opens into more than this is not one. */
const MAX_OPEN_BYTES = 10 * 1024 * 1024;
const MAX_COLUMN = 200;
const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const isZip = (b: Uint8Array): boolean => b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4;

function namesIn(bytes: Uint8Array): string[] {
  const names: string[] = [];
  unzipSync(bytes, { filter: (f) => { names.push(f.name); return false; } });
  return names;
}

export function isXlsx(bytes: Uint8Array): boolean {
  if (!isZip(bytes)) return false;
  try {
    return namesIn(bytes).some((n) => SHEET.test(n));
  } catch {
    return false;
  }
}

function unescape(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex?: string, dec?: string, name?: string) => {
    if (name !== undefined) return ENTITIES[name] ?? whole;
    const code = hex === undefined ? Number(dec) : parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

interface Tag {
  /** Without the namespace: some programs write `x:row`. */
  name: string;
  attributes: string;
  kind: 'open' | 'close' | 'empty';
  /** What comes between this tag and the next. */
  text: string;
}

/** Tags in order, in one pass: a file with thousands of tags that never close takes no longer than a good one. */
function* tagsOf(xml: string): Generator<Tag> {
  let at = xml.indexOf('<');
  while (at >= 0) {
    const next = xml.indexOf('<', at + 1);
    const piece = xml.slice(at + 1, next < 0 ? xml.length : next);
    const end = piece.indexOf('>');
    if (end >= 0) {
      const inside = piece.slice(0, end);
      const name = /^\/?(?:[\w.-]+:)?([\w.-]+)/.exec(inside);
      if (name) {
        const kind = inside.startsWith('/') ? 'close' : inside.endsWith('/') ? 'empty' : 'open';
        yield { name: name[1] as string, attributes: inside.slice(name[0].length), kind, text: unescape(piece.slice(end + 1)) };
      }
    }
    at = next;
  }
}

/** Texts by number. Excel splits one text into pieces when part of it has another format. */
function sharedStringsOf(xml: string): string[] {
  const strings: string[] = [];
  for (const { name, kind, text } of tagsOf(xml)) {
    if (name === 'si' && kind !== 'close') strings.push('');
    else if (name === 't' && kind === 'open' && strings.length > 0) strings[strings.length - 1] += text;
  }
  return strings;
}

/** "C12" → 2. */
function columnOf(reference: string): number {
  let n = 0;
  for (const letter of /^[A-Z]+/.exec(reference)?.[0] ?? '') n = n * 26 + letter.charCodeAt(0) - 64;
  return n - 1;
}

/** Excel stores 12,345 as 12.345, which written as text would be twelve thousand: four places leave no doubt. */
function numberText(value: string): string {
  const n = Number(value);
  return value === '' || !Number.isFinite(n) || Number.isInteger(n) ? value : n.toFixed(4);
}

function rowsOf(xml: string, shared: readonly string[]): Rows {
  const rows: Rows = [];
  let cell: { row: string[]; column: number; type: string | undefined } | null = null;
  for (const { name, attributes, kind, text } of tagsOf(xml)) {
    if (name === 'row' && kind !== 'close') {
      rows.push([]);
      cell = null;
    } else if (name === 'c' && kind !== 'close') {
      const row = rows.at(-1);
      if (row === undefined) continue;
      const reference = /\br="([A-Z]+)\d+"/.exec(attributes)?.[1];
      const column = reference === undefined ? row.length : columnOf(reference);
      cell = column > MAX_COLUMN ? null : { row, column, type: /\bt="(\w+)"/.exec(attributes)?.[1] };
      while (cell !== null && row.length <= column) row.push('');
    } else if (cell !== null && kind === 'open' && name === 't' && cell.type === 'inlineStr') cell.row[cell.column] += text;
    else if (cell !== null && kind === 'open' && name === 'v') {
      cell.row[cell.column] = cell.type === 's' ? (shared[Number(text)] ?? '') : cell.type === undefined || cell.type === 'n' ? numberText(text) : text;
    }
  }
  return rows.filter((r) => r.length > 0);
}

/** Cells of the first sheet as text. Dates come as Excel's day number: only who knows the column can tell them from an amount. */
export function readXlsx(bytes: Uint8Array): Rows {
  const first = namesIn(bytes).filter((n) => SHEET.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0];
  if (first === undefined) return [];
  let open = 0;
  const filter = ({ name, originalSize }: UnzipFileInfo): boolean => {
    if (name !== first && name !== SHARED_STRINGS && name !== WORKBOOK) return false;
    open += originalSize;
    if (open > MAX_OPEN_BYTES) throw new Error('Spreadsheet too large when opened');
    return true;
  };
  const files = unzipSync(bytes, { filter });
  const xml = (name: string): string => (files[name] ? strFromU8(files[name]) : '');
  // Old Mac files count the days from 1904: read as the others, every date would be four years off.
  if (/\bdate1904="(1|true)"/.test(xml(WORKBOOK))) throw new Error('1904 calendar');
  return rowsOf(xml(first), sharedStringsOf(xml(SHARED_STRINGS)));
}
