import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos, ppm } from '../../src/tipos/marcas.js';
import { aplicarJurosMes } from '../../src/juros/aplicar-juros-mes.js';

describe('aplicarJurosMes', () => {
  it('R$ 1.000 a 14,5%', () => {
    expect(aplicarJurosMes(centavos(100000), ppm(145000))).toEqual({ saldo: 114500, juros: 14500 });
  });
  it('juros menor que meio centavo some', () => {
    expect(aplicarJurosMes(centavos(3), ppm(10000)).juros).toBe(0);
  });
  it('R$ 5.000 a 14,5%', () => expect(aplicarJurosMes(centavos(500000), ppm(145000)).saldo).toBe(572500));
  it('half-up: 0,5 centavo sobe', () => expect(aplicarJurosMes(centavos(50), ppm(10000)).juros).toBe(1));
  it('taxa 0 é identidade', () => expect(aplicarJurosMes(centavos(1234), ppm(0))).toEqual({ saldo: 1234, juros: 0 }));
  it('saldo <= 0 não rende juros', () => {
    expect(aplicarJurosMes(centavos(-500), ppm(145000))).toEqual({ saldo: -500, juros: 0 });
    expect(aplicarJurosMes(centavos(0), ppm(145000))).toEqual({ saldo: 0, juros: 0 });
  });
  it('não perde precisão com saldos grandes', () => {
    expect(aplicarJurosMes(centavos(9_000_000_000_000), ppm(145000)).juros).toBe(1_305_000_000_000);
  });

  it('propriedade: monotônica no saldo e na taxa', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000_000 }),
        fc.integer({ min: 0, max: 1_000_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        (s1, s2, t1, t2) => {
          const [sa, sb] = s1 <= s2 ? [s1, s2] : [s2, s1];
          const [ta, tb] = t1 <= t2 ? [t1, t2] : [t2, t1];
          const j = (s: number, t: number) => aplicarJurosMes(centavos(s), ppm(t)).juros;
          return j(sa, ta) <= j(sb, ta) && j(sa, ta) <= j(sa, tb);
        },
      ),
      { numRuns: 1000 },
    );
  });
});
