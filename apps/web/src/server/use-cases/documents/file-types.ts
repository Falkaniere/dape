import { isCsv } from '../../spreadsheet/read-csv';
import { isXlsx } from '../../spreadsheet/read-xlsx';
import type { DocumentSource } from '../../ports/batches-repository';

export const IMAGE_LIMIT_BYTES = 10 * 1024 * 1024;
export const LIMIT_PDF_BYTES = 20 * 1024 * 1024;
export const SPREADSHEET_LIMIT_BYTES = 2 * 1024 * 1024;
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const CSV_MIME = 'text/csv';

export type FileType = { type: 'image'; mime: 'image/jpeg' | 'image/png' | 'image/webp' } | { type: 'pdf'; mime: 'application/pdf' }
  | { type: 'spreadsheet'; mime: typeof XLSX_MIME | typeof CSV_MIME };

const LIMITS: Readonly<Record<FileType['type'], number>> = { image: IMAGE_LIMIT_BYTES, pdf: LIMIT_PDF_BYTES, spreadsheet: SPREADSHEET_LIMIT_BYTES };

export const limitOf = (type: FileType): number => LIMITS[type.type];

export function sourceOf(mime: string): DocumentSource {
  if (mime === 'application/pdf') return 'pdf';
  return mime === XLSX_MIME || mime === CSV_MIME ? 'spreadsheet' : 'photo';
}

const starts = (b: Uint8Array, signature: readonly number[], shift = 0): boolean => signature.every((v, i) => b[shift + i] === v);

/** Excel before 2007 (.xls): a format the app does not open. */
export const isOldSpreadsheet = (bytes: Uint8Array): boolean => starts(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

/** The type comes from the content (magic bytes; CSV, which has none, from being text in columns), never from the name or the reported Content-Type. */
export function detectType(bytes: Uint8Array): FileType | null {
  if (starts(bytes, [0xff, 0xd8, 0xff])) return { type: 'image', mime: 'image/jpeg' };
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { type: 'image', mime: 'image/png' };
  if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return { type: 'image', mime: 'image/webp' };
  if (starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { type: 'pdf', mime: 'application/pdf' };
  if (bytes.length > SPREADSHEET_LIMIT_BYTES) return null;
  if (isXlsx(bytes)) return { type: 'spreadsheet', mime: XLSX_MIME };
  if (isCsv(bytes)) return { type: 'spreadsheet', mime: CSV_MIME };
  return null;
}
