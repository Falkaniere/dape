/** Escritor mínimo de PDF (texto posicionado, Helvetica/WinAnsi), sem dependências e sem `Buffer`: roda no navegador. */

export interface ItemDeTexto {
  x: number;
  y: number;
  tamanho: number;
  texto: string;
}
export interface PaginaDePdf {
  largura: number;
  altura: number;
  itens: readonly ItemDeTexto[];
}

/** Um byte por caractere; o que não cabe em Latin-1 vira "?". */
function bytesDe(texto: string): Uint8Array {
  const saida = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    saida[i] = c <= 255 ? c : 63;
  }
  return saida;
}

function escapar(texto: string): string {
  return texto.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[\r\n]/g, ' ');
}

const num = (n: number): string => (Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '0');

export function escreverPdf(paginas: readonly PaginaDePdf[]): Uint8Array {
  const n = paginas.length;
  // Objetos: 1 catálogo, 2 páginas, 3 fonte, depois (página, conteúdo) por página.
  const idPagina = (i: number): number => 4 + i * 2;
  const objetos: Uint8Array[][] = [
    [bytesDe('<< /Type /Catalog /Pages 2 0 R >>')],
    [bytesDe(`<< /Type /Pages /Kids [${paginas.map((_, i) => `${idPagina(i)} 0 R`).join(' ')}] /Count ${n} >>`)],
    [bytesDe('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')],
  ];
  paginas.forEach((p, i) => {
    objetos.push([bytesDe(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(p.largura)} ${num(p.altura)}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${idPagina(i) + 1} 0 R >>`)]);
    const conteudo = bytesDe(p.itens.map((it) => `BT /F1 ${num(it.tamanho)} Tf 1 0 0 1 ${num(it.x)} ${num(it.y)} Tm (${escapar(it.texto)}) Tj ET`).join('\n'));
    objetos.push([bytesDe(`<< /Length ${conteudo.length} >>\nstream\n`), conteudo, bytesDe('\nendstream')]);
  });

  const partes: Uint8Array[] = [bytesDe('%PDF-1.4\n')];
  let tamanho = partes[0]?.length ?? 0;
  const posicoes: number[] = [];
  objetos.forEach((pedacos, i) => {
    posicoes.push(tamanho);
    const todos = [bytesDe(`${i + 1} 0 obj\n`), ...pedacos, bytesDe('\nendobj\n')];
    for (const p of todos) {
      partes.push(p);
      tamanho += p.length;
    }
  });
  const xref = `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  partes.push(bytesDe(`${xref}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${tamanho}\n%%EOF\n`));

  const total = partes.reduce((s, p) => s + p.length, 0);
  const saida = new Uint8Array(total);
  let deslocamento = 0;
  for (const p of partes) {
    saida.set(p, deslocamento);
    deslocamento += p.length;
  }
  return saida;
}
