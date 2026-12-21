import { describe, expect, it } from 'vitest';
import { serializePrefix } from '../../../../src/server/adapters/ai/prefix';

const tools = [
  { name: 'b_tool', description: 'B', input_schema: { type: 'object', properties: { z: { type: 'string' }, a: { type: 'string' } } } },
  { name: 'a_tool', description: 'A', input_schema: { properties: { x: { type: 'number' } }, type: 'object' } },
];

describe('serializePrefix', () => {
  it('is independent of the order of keys and tools', () => {
    const inverted = [...tools].reverse().map((t) => ({ ...t }));
    expect(serializePrefix('system', inverted)).toBe(serializePrefix('system', tools));
  });

  it('two calls (two users) generate identical bytes', () => {
    const a = Buffer.from(serializePrefix('system', tools));
    const b = Buffer.from(serializePrefix('system', structuredClone(tools)));
    expect(a.equals(b)).toBe(true);
  });

  it('changes when the system changes', () => {
    expect(serializePrefix('one', tools)).not.toBe(serializePrefix('two', tools));
  });
});
