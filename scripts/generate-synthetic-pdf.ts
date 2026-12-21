import { writeFileSync } from 'node:fs';
import { generateStatement } from '../eval/generate-statements';
import { textToPdf } from '../eval/minimal-pdf';

/** A synthetic one-page statement, only for test fixtures. */
const [output] = process.argv.slice(2);
if (!output) {
  process.stderr.write('Uso: tsx scripts/gerar-pdf-sintetico.ts <saida.pdf>\n');
  process.exit(2);
}
writeFileSync(output, textToPdf(generateStatement('itau', 0).linesPdf));
