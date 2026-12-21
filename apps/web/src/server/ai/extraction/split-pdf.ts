import { PDFDocument } from 'pdf-lib';

/** Splits a (password-free) PDF into ranges of up to `pagesPerRange` pages, in order. A short PDF comes back as a single range. */
export async function splitPdf(bytes: Uint8Array, pagesByRange: number): Promise<Uint8Array[]> {
  const source = await PDFDocument.load(bytes, { ignoreEncryption: false });
  const total = source.getPageCount();
  const ranges: Uint8Array[] = [];
  for (let start = 0; start < total; start += pagesByRange) {
    const part = await PDFDocument.create();
    const indices = Array.from({ length: Math.min(pagesByRange, total - start) }, (_, i) => start + i);
    for (const page of await part.copyPages(source, indices)) part.addPage(page);
    ranges.push(await part.save());
  }
  return ranges;
}
