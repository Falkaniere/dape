import { describe, expect, it } from 'vitest';
import { ErroIa } from '../../src/server/portas/cliente-ia';

describe('ErroIa', () => {
  it('carrega o código de domínio e não vaza detalhes na mensagem', () => {
    const erro = new ErroIa('recusa');
    expect(erro).toBeInstanceOf(Error);
    expect(erro.codigo).toBe('recusa');
    expect(erro.message).toBe('erro_ia:recusa');
  });
});
