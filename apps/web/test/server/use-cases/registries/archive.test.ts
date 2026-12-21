import { describe, expect, it } from 'vitest';
import { archive } from '@/server/use-cases/registries/archive';
import { NotFound } from '@/server/use-cases/registries/dependencies';
import { TX, depFalse } from './fakes';

describe('archive', () => {
  it('archives an existing id', async () => {
    const { dep, archived } = depFalse(['c1']);
    expect(await archive(dep, TX, { idempotencyKey: 'k', type: 'archive', target: 'account', id: 'c1' })).toBe('c1');
    expect(archived).toEqual(['c1']);
  });
  it('a nonexistent id (or another user\'s) → NotFound', async () => {
    const { dep } = depFalse([]);
    await expect(archive(dep, TX, { idempotencyKey: 'k', type: 'archive', target: 'account', id: 'x' })).rejects.toBeInstanceOf(NotFound);
  });
});
