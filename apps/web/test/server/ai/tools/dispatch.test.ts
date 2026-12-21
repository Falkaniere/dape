import { describe, expect, it } from 'vitest';
import { dispatchTool } from '@/server/ai/tools/dispatch';
import { TX, dependenciesOnlyReading, golden01 } from './support';

describe('dispatchTool', () => {
  const { dep: map } = dependenciesOnlyReading(golden01.snapshot, golden01.today);
  const dep = { map, proposals: { repo: { insert: async () => undefined }, snapshot: map.snapshot, clock: map.clock, ids: () => 'p1' } };

  it('routes by name', async () => {
    const r = await dispatchTool(dep, TX, 'list_accounts', { type: 'accounts' });
    expect(r.error).toBe(false);
    expect(JSON.parse(r.content)).toHaveProperty('accounts');
  });

  it('an unknown name becomes an error with an instruction, without an exception', async () => {
    const r = await dispatchTool(dep, TX, 'erase_all', {});
    expect(r.error).toBe(true);
    expect(r.content).toContain('propose_entry');
  });
});
