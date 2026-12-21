import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runEvaluation } from '../executor';
import type { Case, Group } from '../executor';
import type { ClientAi, ResponseAi } from '../../apps/web/src/server/ports/client-ai';

const response = (block: ResponseAi['blocks'][number], costMicroUsd: number): ResponseAi => ({
  blocks: [block], stopped: block.type === 'tool_use' ? 'tool_use' : 'end', model: 'claude-haiku-5-5', tokens: 1, usage: { input: 1, output: 1, cacheWrite: 0, cacheReading: 0 }, costMicroUsd,
});
const marketCase: Case = { id: 't1', group: 'text', input: 'mercado SEGREDO 84,90', expected: { type: 'proposal', entry: 'expense', cents: 8490, method: null, installments: null } };
const propose = { type: 'tool_use' as const, id: 'x', name: 'propose_entry', input: { type: 'expense', value_text: '84,90', method_id: null, installments_text: null } };

function clock() {
  let t = 0;
  return () => (t += 100);
}

describe('runEvaluation', () => {
  it('evaluates, measures latency and cost, and groups by group', async () => {
    const ai: ClientAi = { chat: async () => response(propose, 400) };
    const r = await runEvaluation({ ai, nowMs: clock() }, [marketCase, { ...marketCase, id: 't2', expected: { ...(marketCase.expected as object), cents: 1 } }], { route: 'text', model: 'claude-haiku-5-5', effort: 'low', limitUsd: 1 });
    expect(r.executed).toBe(2);
    expect(r.summary).toMatchObject({ approved: 1, cases: 2, costMicroUsd: 800 });
    expect(r.byGroup['text']).toMatchObject({ approved: 1 });
    expect(r.interruptedByLimit).toBe(false);
    expect(r.results[0]?.latencyMs).toBe(100);
  });

  it('stops on reaching the US$ limit and does not call the AI above it', async () => {
    let calls = 0;
    const ai: ClientAi = { chat: async () => (calls++, response(propose, 600_000)) };
    const cases = Array.from({ length: 5 }, (_, i) => ({ ...marketCase, id: `t${i}` }));
    const r = await runEvaluation({ ai, nowMs: clock() }, cases, { route: 'text', model: 'claude-haiku-5-5', effort: 'low', limitUsd: 1 });
    expect(calls).toBe(2);
    expect(r).toMatchObject({ interruptedByLimit: true, executed: 2, total: 5 });
  });

  it('an AI error becomes the case\'s failure and the report does not carry the cases\' text', async () => {
    const ai: ClientAi = { chat: async () => { throw new Error('boom'); } };
    const r = await runEvaluation({ ai, nowMs: clock() }, [marketCase], { route: 'text', model: 'claude-haiku-5-5', effort: 'low', limitUsd: 1 });
    expect(r.results[0]).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).not.toContain('Secret');
  });
});

describe('case files', () => {
  const parse = (name: string) => readFileSync(join(__dirname, '../cases', name), 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as { id: string; input: string; expected: Record<string, unknown> });

  it('have the plan\'s size and unique ids', () => {
    const groups: Record<Group, number> = { text: parse('text.jsonl').length, questions: parse('questions.jsonl').length, injection: parse('injection.jsonl').length };
    expect(groups.text).toBeGreaterThanOrEqual(78);
    expect(groups.questions).toBeGreaterThanOrEqual(28);
    expect(groups.injection).toBeGreaterThanOrEqual(10);
    for (const file of ['text.jsonl', 'questions.jsonl', 'injection.jsonl']) {
      const ids = parse(file).map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('include ambiguous/incomplete and installment cases', () => {
    const text = parse('text.jsonl');
    expect(text.filter((c) => c.expected['type'] === 'incomplete').length).toBeGreaterThanOrEqual(10);
    expect(text.filter((c) => typeof c.expected['installments'] === 'number').length).toBeGreaterThanOrEqual(5);
  });
});
