import { writePdf } from './write-pdf';
import type { ItemText, PagePdf } from './write-pdf';

/**
 * Unlocking a password-protected PDF IN THE BROWSER (pdf.js). The password only exists as an argument of this call:
 * it is not stored, logged or sent; only the unlocked PDF goes on to the server.
 *
 * Recorded choice: pdf.js does not rewrite a PDF without encryption, so we rebuild the document from the positioned text
 * of each page (same page count and extractable text, Helvetica font; images and fine layout are lost).
 * For text-PDF statements this is enough for the AI to read; image-only PDFs are not supported this way.
 */

export type UnlockResult =
  | { type: 'ok'; bytes: Uint8Array; pages: number }
  | { type: 'password_required' }
  | { type: 'wrong_password' }
  | { type: 'error' };

interface ItemPdfjs {
  str?: string;
  transform?: number[];
  height?: number;
}
interface PagePdfjs {
  view: number[];
  getTextContent(): Promise<{ items: ItemPdfjs[] }>;
}
interface DocumentPdfjs {
  numPages: number;
  getPage(n: number): Promise<PagePdfjs>;
}
interface TaskPdfjs {
  promise: Promise<DocumentPdfjs>;
  destroy(): Promise<void>;
}
export interface Pdfjs {
  getDocument(options: { data: Uint8Array; password?: string }): TaskPdfjs;
  GlobalWorkerOptions?: { workerSrc: string };
}

const NEEDS_PASSWORD = 1;
const INCORRECT_PASSWORD = 2;

export async function loadPdfjs(): Promise<Pdfjs> {
  const module = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as Pdfjs;
  if (typeof window !== 'undefined' && module.GlobalWorkerOptions && !module.GlobalWorkerOptions.workerSrc) {
    module.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  }
  return module;
}

function errorCode(error: unknown): number | null {
  return error !== null && typeof error === 'object' && (error as { name?: string }).name === 'PasswordException' ? ((error as { code?: number }).code ?? null) : null;
}

/** pdf.js transfers the buffer to the worker: we always pass a copy. */
const copy = (bytes: Uint8Array): Uint8Array => bytes.slice();

/** `true` if the PDF requires a password to open. */
export async function pdfNeedsPassword(bytes: Uint8Array, load: () => Promise<Pdfjs> = loadPdfjs): Promise<boolean> {
  const pdfjs = await load();
  const task = pdfjs.getDocument({ data: copy(bytes) });
  try {
    await task.promise;
    return false;
  } catch (error) {
    return errorCode(error) === NEEDS_PASSWORD || errorCode(error) === INCORRECT_PASSWORD;
  } finally {
    await task.destroy();
  }
}

function pageItems(items: readonly ItemPdfjs[]): ItemText[] {
  return items.flatMap((it) => {
    const t = it.transform;
    if (!it.str || it.str.trim() === '' || !t || t.length < 6) return [];
    return [{ x: t[4] as number, y: t[5] as number, size: it.height && it.height > 0 ? it.height : Math.abs(t[3] as number) || 10, text: it.str }];
  });
}

export async function unlockPdf(bytes: Uint8Array, password: string, load: () => Promise<Pdfjs> = loadPdfjs): Promise<UnlockResult> {
  const pdfjs = await load();
  const task = pdfjs.getDocument({ data: copy(bytes), password: password });
  let doc: DocumentPdfjs;
  try {
    doc = await task.promise;
  } catch (error) {
    await task.destroy();
    const code = errorCode(error);
    if (code === INCORRECT_PASSWORD) return { type: 'wrong_password' };
    if (code === NEEDS_PASSWORD) return { type: 'password_required' };
    return { type: 'error' };
  }
  try {
    const pages: PagePdf[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const [x0 = 0, y0 = 0, x1 = 595, y1 = 842] = page.view;
      pages.push({ width: x1 - x0, height: y1 - y0, items: pageItems((await page.getTextContent()).items) });
    }
    return { type: 'ok', bytes: writePdf(pages), pages: pages.length };
  } catch {
    return { type: 'error' };
  } finally {
    await task.destroy();
  }
}
