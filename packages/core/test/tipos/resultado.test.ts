import { describe, expect, it } from 'vitest';
import { falha, ok } from '../../src/tipos/resultado';

describe('Resultado', () => {
  it('ok carrega o valor', () => expect(ok(3)).toEqual({ ok: true, valor: 3 }));
  it('falha carrega o erro', () => expect(falha('x')).toEqual({ ok: false, erro: 'x' }));
});
