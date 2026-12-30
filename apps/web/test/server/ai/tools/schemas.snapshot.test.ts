import { describe, expect, it } from 'vitest';
import { toolsDefinitions } from '@/server/ai/tools/definitions';

type Schema = { type?: string; properties?: Record<string, unknown>; required?: string[]; additionalProperties?: unknown };

function keys(amount: unknown, output: string[] = []): string[] {
  if (Array.isArray(amount)) amount.forEach((v) => keys(v, output));
  else if (amount !== null && typeof amount === 'object') {
    for (const [k, v] of Object.entries(amount)) {
      output.push(k);
      keys(v, output);
    }
  }
  return output;
}

describe('Tools JSON Schema', () => {
  const tools = toolsDefinitions();

  it('exactly five, in a fixed order and all strict', () => {
    expect(tools.map((t) => t.name)).toEqual(['propose_transaction', 'query_numbers', 'simulate_purchase', 'list_accounts', 'decline_off_topic']);
    expect(tools.every((t) => t.strict === true)).toBe(true);
  });

  it('additionalProperties:false and all fields in required', () => {
    for (const t of tools) {
      const e = t.input_schema as Schema;
      expect(e.type).toBe('object');
      expect(e.additionalProperties).toBe(false);
      expect([...(e.required ?? [])].sort()).toEqual(Object.keys(e.properties ?? {}).sort());
    }
  });

  it('no key of any schema contains "user"', () => {
    for (const t of tools) expect(keys(t.input_schema).filter((k) => /user/i.test(k))).toEqual([]);
  });

  it('snapshot of the generated JSON Schema', () => {
    expect(tools.map((t) => ({ name: t.name, strict: t.strict, input_schema: t.input_schema }))).toMatchSnapshot();
  });
});
