import { writeFileSync } from 'node:fs';
import { gerarFatura } from '../eval/gerar-faturas';
import { pdfDeTexto } from '../eval/pdf-minimo';

/** Uma fatura sintética de uma página, só para fixtures de teste. */
const [saida] = process.argv.slice(2);
if (!saida) {
  process.stderr.write('Uso: tsx scripts/gerar-pdf-sintetico.ts <saida.pdf>\n');
  process.exit(2);
}
writeFileSync(saida, pdfDeTexto(gerarFatura('itau', 0).linhasDoPdf));
