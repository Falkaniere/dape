import { strFromU8, unzipSync } from 'fflate';
import type { UnzipFileInfo } from 'fflate';
import type { Rows } from './read-csv';

const SHARED_STRINGS = 'xl/sharedStrings.xml';
const SHEET = /^xl\/worksheets\/[^/]+\.xml$/;
/** Far above any statement; a small file that opens into more than this is not one. */
const MAX_OPEN_BYTES = 20 * 1024 * 1024;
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

/** All the text inside an element, joined: Excel splits one text into pieces when part of it has another format. */
const textOf = (xml: string): string => [...xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => unescape(m[1] ?? '')).join('');

/** "C12" → 2. */
function columnOf(reference: string): number {
  let n = 0;
  for (const letter of /^[A-Z]+/.exec(reference)?.[0] ?? '') n = n * 26 + letter.charCodeAt(0) - 64;
  return n - 1;
}

function cellText(attributes: string, content: string, shared: readonly string[]): string {
  const type = /\bt="(\w+)"/.exec(attributes)?.[1];
  if (type === 'inlineStr') return textOf(content);
  const value = unescape(/<v[^>]*>([^<]*)<\/v>/.exec(content)?.[1] ?? '');
  return type === 's' ? (shared[Number(value)] ?? '') : value;
}

/** Cells of the first sheet as text. Dates come as Excel's day number: only who knows the column can tell them from an amount. */
export function readXlsx(bytes: Uint8Array): Rows {
  const first = namesIn(bytes).filter((n) => SHEET.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0];
  if (first === undefined) return [];
  let open = 0;
  const filter = ({ name, originalSize }: UnzipFileInfo): boolean => {
    if (name !== first && name !== SHARED_STRINGS) return false;
    open += originalSize;
    if (open > MAX_OPEN_BYTES) throw new Error('Spreadsheet too large when opened');
    return true;
  };
  const files = unzipSync(bytes, { filter });
  const xml = (name: string): string => (files[name] ? strFromU8(files[name]) : '');
  const shared = [...xml(SHARED_STRINGS).matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1] ?? ''));
  return [...xml(first).matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)].map((row) => {
    const cells: string[] = [];
    for (const m of (row[1] ?? '').matchAll(/<c(?:\s([^>]*?))?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const reference = /\br="([A-Z]+)\d+"/.exec(m[1] ?? '')?.[1];
      const column = reference === undefined ? cells.length : columnOf(reference);
      if (column > MAX_COLUMN) continue;
      while (cells.length <= column) cells.push('');
      cells[column] = cellText(m[1] ?? '', m[2] ?? '', shared);
    }
    return cells;
  });
}
