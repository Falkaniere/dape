import { writeFileSync } from 'node:fs';
import { generateInvoice } from '../eval/generate-invoices';
import { textPdf } from '../eval/pdf-min';

/** A one-page synthetic invoice, only for test fixtures. */
const [output] = process.argv.slice(2);
if (!output) {
  process.stderr.write('Uso: tsx scripts/gerar-pdf-sintetico.ts <saida.pdf>\n');
  process.exit(2);
}
writeFileSync(output, textPdf(generateInvoice('itau', 0).pdfLines));
