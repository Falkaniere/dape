import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos } from '../../src/tipos/marcas.js';
import { formatarBR } from '../../src/dinheiro/formatar-br.js';
import { lerValorBR } from '../../src/dinheiro/ler-valor-br.js';

describe('valor (propriedades)', () => {
  it('lerValorBR(formatarBR(c)) devolve c para c em [1, 10^12]', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000_000_000 }), (n) => {
        const r = lerValorBR(formatarBR(centavos(n)));
        return r.ok && r.valor === n;
      }),
      { numRuns: 2000 },
    );
  });
});
