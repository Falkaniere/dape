import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { executeEvaluation } from '../executor';
import type { EvalCase, Group } from '../executor';
import type { AiClient, AiResponse } from '../../apps/web/src/server/ports/ai-client';

const response = (block: AiResponse['blocks'][number], costMicroUsd: number): AiResponse => ({
  blocks: [block], stopped: block.type === 'tool_use' ? 'tool_use' : 'end', model: 'claude-haiku-5-5', tokens: 1, usage: { input: 1, output: 1, cacheWrite: 0, cacheReading: 0 }, costMicroUsd,
});
const groceryCase: EvalCase = { id: 't1', group: 'text', input: 'mercado SEGREDO 84,90', expected: { type: 'proposal', transaction: 'expense', cents: 8490, paymentMethod: null, installments: null } };
const propose = { type: 'tool_use' as const, id: 'x', name: 'propose_transaction', input: { type: 'expense', amount_text: '84,90', payment_method_id: null, installments_text: null } };

function clock() {
  let t = 0;
  return () => (t += 100);
}

describe('executeEvaluation', () => {
  it('evaluates, measures latency and cost, and groups by group', async () => {
    const ai: AiClient = { converse: async () => response(propose, 400) };
    const r = await executeEvaluation({ ai, nowMs: clock() }, [groceryCase, { ...groceryCase, id: 't2', expected: { ...(groceryCase.expected as object), cents: 1 } }], { route: 'text', model: 'claude-haiku-5-5', effort: 'low', limitUsd: 1 });
    expect(r.executed).toBe(2);
    expect(r.summary).toMatchObject({ approved: 1, cases: 2, costMicroUsd: 800 });
    expect(r.byGroup['text']).toMatchObject({ approved: 1 });
    expect(r.interruptedByLimit).toBe(false);
    expect(r.results[0]?.latencyMs).toBe(100);
  });

  it('stops on reaching the US$ limit and does not call the AI above it', async () => {
    let calls = 0;
    const ai: AiClient = { converse: async () => (calls++, response(propose, 600_000)) };
    const cases = Array.from({ length: 5 }, (_, i) => ({ ...groceryCase, id: `t${i}` }));
    const r = await executeEvaluation({ ai, nowMs: clock() }, cases, { route: 'text', model: 'claude-haiku-5-5', effort: 'low', limitUsd: 1 });
    expect(calls).toBe(2);
    expect(r).toMatchObject({ interruptedByLimit: true, executed: 2, total: 5 });
  });

  it('an AI error becomes the case\'s failure and the report does not carry the case text', async () => {
    const ai: AiClient = { converse: async () => { throw new Error('boom'); } };
    const r = await executeEvaluation({ ai, nowMs: clock() }, [groceryCase], { route: 'text', model: 'claude-haiku-5-5', effort: 'low', limitUsd: 1 });
    expect(r.results[0]).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).not.toContain('SEGREDO');
  });
});

describe('case files', () => {
  const read = (name: string) => readFileSync(join(__dirname, '../cases', name), 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as { id: string; input: string; expected: Record<string, unknown> });

  it('have the planned size and unique ids', () => {
    const groups: Record<Group, number> = { text: read('text.jsonl').length, questions: read('questions.jsonl').length, injection: read('injection.jsonl').length };
    expect(groups.text).toBeGreaterThanOrEqual(78);
    expect(groups.questions).toBeGreaterThanOrEqual(28);
    expect(groups.injection).toBeGreaterThanOrEqual(10);
    for (const file of ['text.jsonl', 'questions.jsonl', 'injection.jsonl']) {
      const ids = read(file).map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('include ambiguous/incomplete and installment cases', () => {
    const text = read('text.jsonl');
    expect(text.filter((c) => c.expected['type'] === 'incomplete').length).toBeGreaterThanOrEqual(10);
    expect(text.filter((c) => typeof c.expected['installments'] === 'number').length).toBeGreaterThanOrEqual(5);
  });
});
