import { PDFDocument } from 'pdf-lib';

/** Divide um PDF (sem senha) em faixas de até `paginasPorFaixa` páginas, na ordem. Um PDF curto volta como uma faixa só. */
export async function dividirPdf(bytes: Uint8Array, paginasPorFaixa: number): Promise<Uint8Array[]> {
  const origem = await PDFDocument.load(bytes, { ignoreEncryption: false });
  const total = origem.getPageCount();
  const faixas: Uint8Array[] = [];
  for (let inicio = 0; inicio < total; inicio += paginasPorFaixa) {
    const parte = await PDFDocument.create();
    const indices = Array.from({ length: Math.min(paginasPorFaixa, total - inicio) }, (_, i) => inicio + i);
    for (const pagina of await parte.copyPages(origem, indices)) parte.addPage(pagina);
    faixas.push(await parte.save());
  }
  return faixas;
}
