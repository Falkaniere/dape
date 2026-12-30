import { describe, expect, it } from 'vitest';
import { dispatchTool } from '@/server/ai/tools/dispatch';
import { TX, readOnlyDependencies, golden01 } from './support';

describe('dispatchTool', () => {
  const { dep: numbers } = readOnlyDependencies(golden01.snapshot, golden01.today);
  const dep = { numbers, proposals: { repo: { insert: async () => undefined }, snapshot: numbers.snapshot, clock: numbers.clock, ids: () => 'p1' } };

  it('roteia pelo nome', async () => {
    const r = await dispatchTool(dep, TX, 'list_accounts', { type: 'accounts' });
    expect(r.error).toBe(false);
    expect(JSON.parse(r.content)).toHaveProperty('accounts');
  });

  it('a refusal reads nothing and only marks the turn as declined', async () => {
    expect(await dispatchTool(dep, TX, 'decline_off_topic', {})).toMatchObject({ error: false, declined: true });
  });

  it('an unknown name becomes an error with an instruction, no exception', async () => {
    const r = await dispatchTool(dep, TX, 'delete_everything', {});
    expect(r.error).toBe(true);
    expect(r.content).toContain('propose_transaction');
  });
});
