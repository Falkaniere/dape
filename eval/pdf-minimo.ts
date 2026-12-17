/** PDF de uma página só com texto (Helvetica, WinAnsi). Suficiente para faturas sintéticas; sem dependências. */
export function pdfDeTexto(linhas: readonly string[]): Buffer {
  const escapar = (t: string): string => t.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const conteudo = ['BT', '/F1 10 Tf', '12 TL', '40 800 Td', ...linhas.map((l) => `(${escapar(l)}) Tj T*`), 'ET'].join('\n');
  const corpo = Buffer.from(conteudo, 'latin1');
  const objetos: Buffer[] = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>'),
    Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),
    Buffer.concat([Buffer.from(`<< /Length ${corpo.length} >>\nstream\n`), corpo, Buffer.from('\nendstream')]),
  ];
  const partes: Buffer[] = [Buffer.from('%PDF-1.4\n')];
  const posicoes: number[] = [];
  let tamanho = partes[0]?.length ?? 0;
  objetos.forEach((obj, i) => {
    posicoes.push(tamanho);
    const bloco = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), obj, Buffer.from('\nendobj\n')]);
    partes.push(bloco);
    tamanho += bloco.length;
  });
  const xref = [`xref\n0 ${objetos.length + 1}\n`, '0000000000 65535 f \n', ...posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`)].join('');
  partes.push(Buffer.from(`${xref}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${tamanho}\n%%EOF\n`));
  return Buffer.concat(partes);
}
