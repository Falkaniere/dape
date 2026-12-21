import { describe, expect, it } from 'vitest';
import { dateCivil } from '@dape/core';
import { undoEntry } from '@/server/use-cases/proposals/undo-entry';
import type { Tx } from '@/server/ports/executor-transactional';
import type { ResultUndo } from '@/server/ports/repository-entries';

const clock = { today: () => dateCivil('2027-01-05'), now: () => new Date('2027-01-05T12:00:00Z') };
const dep = (r: ResultUndo, calls: Date[] = []) => ({
  clock,
  entries: {
    undo: async (_t: Tx, _id: string, q: Date) => (calls.push(q), r),
  } as never,
});

describe('undoEntry', () => {
  it('passes the clock\'s instant on and returns the result', async () => {
    const calls: Date[] = [];
    expect(await undoEntry(dep('undone', calls), {} as Tx, 'l1')).toBe('undone');
    expect(calls).toEqual([new Date('2027-01-05T12:00:00Z')]);
  });
  it('already undone and not found', async () => {
    expect(await undoEntry(dep('already_undone'), {} as Tx, 'l1')).toBe('already_undone');
    expect(await undoEntry(dep('not_found'), {} as Tx, 'l1')).toBe('not_found');
  });
});
