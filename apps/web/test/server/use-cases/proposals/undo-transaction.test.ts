import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import { undoTransaction } from '@/server/use-cases/proposals/undo-transaction';
import type { Tx } from '@/server/ports/db-transaction-executor';
import type { ResultUndo } from '@/server/ports/transactions-repository';

const clock = { today: () => civilDate('2027-01-05'), now: () => new Date('2027-01-05T12:00:00Z') };
const dep = (r: ResultUndo, calls: Date[] = [], forgotten: string[] = []) => ({
  clock,
  transactions: {
    undo: async (_t: Tx, _id: string, q: Date) => (calls.push(q), r),
    forgetReportedTotalOf: async (_t: Tx, id: string) => void forgotten.push(id),
  } as never,
});

describe('undoTransaction', () => {
  it('passes on the clock\'s instant and returns the result', async () => {
    const calls: Date[] = [];
    expect(await undoTransaction(dep('undone', calls), {} as Tx, 'l1')).toBe('undone');
    expect(calls).toEqual([new Date('2027-01-05T12:00:00Z')]);
  });
  it('the statement of an undone payment is no longer said to be settled', async () => {
    const forgotten: string[] = [];
    await undoTransaction(dep('undone', [], forgotten), {} as Tx, 'l1');
    await undoTransaction(dep('already_undone', [], forgotten), {} as Tx, 'l2');
    expect(forgotten).toEqual(['l1']);
  });
  it('already undone and not found', async () => {
    expect(await undoTransaction(dep('already_undone'), {} as Tx, 'l1')).toBe('already_undone');
    expect(await undoTransaction(dep('not_found'), {} as Tx, 'l1')).toBe('not_found');
  });
});
