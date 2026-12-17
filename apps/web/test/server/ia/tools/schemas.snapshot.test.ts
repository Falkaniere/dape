import { describe, expect, it } from 'vitest';
import { definicoesDasTools } from '@/server/ia/tools/definicoes';

type Esquema = { type?: string; properties?: Record<string, unknown>; required?: string[]; additionalProperties?: unknown };

function chaves(valor: unknown, saida: string[] = []): string[] {
  if (Array.isArray(valor)) valor.forEach((v) => chaves(v, saida));
  else if (valor !== null && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      saida.push(k);
      chaves(v, saida);
    }
  }
  return saida;
}

describe('JSON Schema das tools', () => {
  const tools = definicoesDasTools();

  it('são exatamente quatro, em ordem fixa e todas strict', () => {
    expect(tools.map((t) => t.name)).toEqual(['propor_lancamento', 'consultar_mapa', 'simular_compra', 'listar_contas']);
    expect(tools.every((t) => t.strict === true)).toBe(true);
  });

  it('additionalProperties:false e todos os campos em required', () => {
    for (const t of tools) {
      const e = t.input_schema as Esquema;
      expect(e.type).toBe('object');
      expect(e.additionalProperties).toBe(false);
      expect([...(e.required ?? [])].sort()).toEqual(Object.keys(e.properties ?? {}).sort());
    }
  });

  it('nenhuma chave de nenhum schema contém "user"', () => {
    for (const t of tools) expect(chaves(t.input_schema).filter((k) => /user/i.test(k))).toEqual([]);
  });

  it('snapshot do JSON Schema gerado', () => {
    expect(tools.map((t) => ({ name: t.name, strict: t.strict, input_schema: t.input_schema }))).toMatchSnapshot();
  });
});
