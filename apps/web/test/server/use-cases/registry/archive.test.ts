import { describe, expect, it } from 'vitest';
import { archive } from '@/server/use-cases/registry/archive';
import { NotFound } from '@/server/use-cases/registry/dependencies';
import { TX, depFake } from './fakes';

describe('archive', () => {
  it('archives an existing id', async () => {
    const { dep, archived } = depFake(['c1']);
    expect(await archive(dep, TX, { idempotencyKey: 'k', type: 'archive', target: 'account', id: 'c1' })).toBe('c1');
    expect(archived).toEqual(['c1']);
  });
  it('a debt is settled on today\'s civil date', async () => {
    const { dep, archivedAt } = depFake(['d1']);
    await archive(dep, TX, { idempotencyKey: 'k', type: 'archive', target: 'debt', id: 'd1' });
    expect(archivedAt).toEqual([{ now: new Date('2027-01-05T12:00:00Z'), today: '2027-01-05' }]);
  });
  it('nonexistent id (or another user\'s) → NotFound', async () => {
    const { dep } = depFake([]);
    await expect(archive(dep, TX, { idempotencyKey: 'k', type: 'archive', target: 'account', id: 'x' })).rejects.toBeInstanceOf(NotFound);
  });
});
