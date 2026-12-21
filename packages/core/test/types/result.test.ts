import { describe, expect, it } from 'vitest';
import { failure, ok } from '../../src/types/result';

describe('Resultado', () => {
  it('ok carrega o valor', () => expect(ok(3)).toEqual({ ok: true, value: 3 }));
  it('falha carrega o erro', () => expect(failure('x')).toEqual({ ok: false, error: 'x' }));
});
