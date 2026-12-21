import { describe, expect, it } from 'vitest';
import { HELP, parseArguments } from '../arguments';

describe('parseArguments', () => {
  it('--help documenta o uso', () => {
    expect(parseArguments(['--help'])).toEqual({ ok: false, help: true });
    expect(HELP).toContain('--limit-usd');
    expect(HELP).toContain('REQUIRED');
  });

  it('--limit-usd is required', () => {
    const r = parseArguments(['--route', 'text']);
    expect(r).toMatchObject({ ok: false, help: false });
    expect(JSON.stringify(r)).toContain('--limit-usd');
    expect(parseArguments(['--route', 'text', '--limit-usd', '0']).ok).toBe(false);
  });

  it('applies the per-route defaults', () => {
    expect(parseArguments(['--route', 'text', '--limit-usd', '5'])).toEqual({
      ok: true, arguments: { route: 'text', model: 'claude-haiku-5-5', effort: 'low', limitUsd: 5 },
    });
    expect(parseArguments(['--route', 'documents', '--limit-usd', '2,5', '--model', 'claude-sonnet-5-5'])).toEqual({
      ok: true, arguments: { route: 'documents', model: 'claude-sonnet-5-5', effort: 'medium', limitUsd: 2.5 },
    });
  });

  it('rejeita rota, modelo e effort desconhecidos', () => {
    expect(parseArguments(['--route', 'x', '--limit-usd', '1']).ok).toBe(false);
    expect(parseArguments(['--route', 'text', '--limit-usd', '1', '--model', 'gpt']).ok).toBe(false);
    expect(parseArguments(['--route', 'text', '--limit-usd', '1', '--effort', 'max']).ok).toBe(false);
  });
});
