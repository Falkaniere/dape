import { describe, expect, it } from 'vitest';
import { AJUDA, lerArgumentos } from '../argumentos';

describe('lerArgumentos', () => {
  it('--help documenta o uso', () => {
    expect(lerArgumentos(['--help'])).toEqual({ ok: false, ajuda: true });
    expect(AJUDA).toContain('--limite-usd');
    expect(AJUDA).toContain('OBRIGATÓRIO');
  });

  it('--limite-usd é obrigatório', () => {
    const r = lerArgumentos(['--rota', 'texto']);
    expect(r).toMatchObject({ ok: false, ajuda: false });
    expect(JSON.stringify(r)).toContain('--limite-usd');
    expect(lerArgumentos(['--rota', 'texto', '--limite-usd', '0']).ok).toBe(false);
  });

  it('aplica os padrões por rota', () => {
    expect(lerArgumentos(['--rota', 'texto', '--limite-usd', '5'])).toEqual({
      ok: true, argumentos: { rota: 'texto', modelo: 'claude-haiku-5-5', effort: 'low', limiteUsd: 5 },
    });
    expect(lerArgumentos(['--rota', 'documentos', '--limite-usd', '2,5', '--modelo', 'claude-sonnet-5-5'])).toEqual({
      ok: true, argumentos: { rota: 'documentos', modelo: 'claude-sonnet-5-5', effort: 'medium', limiteUsd: 2.5 },
    });
  });

  it('rejeita rota, modelo e effort desconhecidos', () => {
    expect(lerArgumentos(['--rota', 'x', '--limite-usd', '1']).ok).toBe(false);
    expect(lerArgumentos(['--rota', 'texto', '--limite-usd', '1', '--modelo', 'gpt']).ok).toBe(false);
    expect(lerArgumentos(['--rota', 'texto', '--limite-usd', '1', '--effort', 'max']).ok).toBe(false);
  });
});
