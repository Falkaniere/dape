/** Minimal PDF writer (positioned text, Helvetica/WinAnsi), with no dependencies and no `Buffer`: runs in the browser. */

export interface TextItem {
  x: number;
  y: number;
  size: number;
  text: string;
}
export interface PdfPage {
  width: number;
  height: number;
  items: readonly TextItem[];
}

/** One byte per character; what does not fit in Latin-1 becomes "?". */
function bytesOf(text: string): Uint8Array {
  const output = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    output[i] = c <= 255 ? c : 63;
  }
  return output;
}

function escape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[\r\n]/g, ' ');
}

const num = (n: number): string => (Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '0');

export function writePdf(pages: readonly PdfPage[]): Uint8Array {
  const n = pages.length;
  // Objects: 1 catalog, 2 pages, 3 font, then (page, content) per page.
  const idPage = (i: number): number => 4 + i * 2;
  const objects: Uint8Array[][] = [
    [bytesOf('<< /Type /Catalog /Pages 2 0 R >>')],
    [bytesOf(`<< /Type /Pages /Kids [${pages.map((_, i) => `${idPage(i)} 0 R`).join(' ')}] /Count ${n} >>`)],
    [bytesOf('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')],
  ];
  pages.forEach((p, i) => {
    objects.push([bytesOf(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(p.width)} ${num(p.height)}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${idPage(i) + 1} 0 R >>`)]);
    const content = bytesOf(p.items.map((it) => `BT /F1 ${num(it.size)} Tf 1 0 0 1 ${num(it.x)} ${num(it.y)} Tm (${escape(it.text)}) Tj ET`).join('\n'));
    objects.push([bytesOf(`<< /Length ${content.length} >>\nstream\n`), content, bytesOf('\nendstream')]);
  });

  const parts: Uint8Array[] = [bytesOf('%PDF-1.4\n')];
  let size = parts[0]?.length ?? 0;
  const positions: number[] = [];
  objects.forEach((pieces, i) => {
    positions.push(size);
    const all = [bytesOf(`${i + 1} 0 obj\n`), ...pieces, bytesOf('\nendobj\n')];
    for (const p of all) {
      parts.push(p);
      size += p.length;
    }
  });
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${positions.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  parts.push(bytesOf(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${size}\n%%EOF\n`));

  const total = parts.reduce((s, p) => s + p.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    output.set(p, offset);
    offset += p.length;
  }
  return output;
}
