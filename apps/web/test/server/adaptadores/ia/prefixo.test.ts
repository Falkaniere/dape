import { describe, expect, it } from 'vitest';
import { serializarPrefixo } from '../../../../src/server/adaptadores/ia/prefixo';

const tools = [
  { name: 'b_tool', description: 'B', input_schema: { type: 'object', properties: { z: { type: 'string' }, a: { type: 'string' } } } },
  { name: 'a_tool', description: 'A', input_schema: { properties: { x: { type: 'number' } }, type: 'object' } },
];

describe('serializarPrefixo', () => {
  it('é independente da ordem das chaves e das tools', () => {
    const invertido = [...tools].reverse().map((t) => ({ ...t }));
    expect(serializarPrefixo('sistema', invertido)).toBe(serializarPrefixo('sistema', tools));
  });

  it('duas chamadas (dois usuários) geram bytes idênticos', () => {
    const a = Buffer.from(serializarPrefixo('sistema', tools));
    const b = Buffer.from(serializarPrefixo('sistema', structuredClone(tools)));
    expect(a.equals(b)).toBe(true);
  });

  it('muda quando o system muda', () => {
    expect(serializarPrefixo('um', tools)).not.toBe(serializarPrefixo('dois', tools));
  });
});
