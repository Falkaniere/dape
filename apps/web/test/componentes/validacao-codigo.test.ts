import { describe, expect, it } from 'vitest';
import { normalizarCodigo, validarCodigo } from '@/componentes/entrar/validacao';

describe('validarCodigo', () => {
  it('6 dígitos é válido', () => expect(validarCodigo('123456')).toEqual({ ok: true, codigo: '123456' }));
  it('ignora espaços (colagem do e-mail)', () => expect(validarCodigo(' 123 456 ')).toEqual({ ok: true, codigo: '123456' }));
  it.each(['12345', '1234567', '12345a', 'abcdef', '', '12-456'])('%j é inválido', (c) => {
    expect(validarCodigo(c)).toEqual({ ok: false, mensagem: 'O código tem 6 números.' });
  });
  it('normalizarCodigo tira o que não é dígito só dos espaços', () => expect(normalizarCodigo('1 2 3')).toBe('123'));
});
describe('validarEmail', () => {
  it('formato básico', async () => {
    const { validarEmail } = await import('@/componentes/entrar/validacao');
    expect(validarEmail('a@b.co')).toBe(true);
    expect(validarEmail('sem-arroba')).toBe(false);
    expect(validarEmail('a@b')).toBe(false);
  });
});
