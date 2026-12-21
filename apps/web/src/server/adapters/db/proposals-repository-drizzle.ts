import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '../../ports/db-transaction-executor';
import type { NewProposal, LockedProposal, ProposalsRepository } from '../../ports/proposals-repository';
import { drizzleOf } from './with-user-db-transaction';
import * as t from './schema';

export class ProposalsRepositoryDrizzle implements ProposalsRepository {
  async insert(tx: Tx, p: NewProposal): Promise<void> {
    await drizzleOf(tx).insert(t.proposals).values({
      id: p.id, status: 'pending', data: p.data, missingFields: p.missingFields,
      suspectedDuplicateOf: p.suspectedDuplicateOf, batchId: p.batchId ?? null, messageId: p.messageId ?? null,
    } as never);
  }

  async lock(tx: Tx, id: string): Promise<LockedProposal | null> {
    const [p] = await drizzleOf(tx).select().from(t.proposals).where(eq(t.proposals.id, id)).for('update');
    return p ? { id: p.id, status: p.status, data: p.data, missingFields: p.missingFields, transactionId: p.transactionId } : null;
  }

  async markConfirmed(tx: Tx, id: string, transactionId: string): Promise<void> {
    await drizzleOf(tx).update(t.proposals).set({ status: 'confirmed', transactionId }).where(eq(t.proposals.id, id));
  }

  async discard(tx: Tx, ids: readonly string[]): Promise<void> {
    await drizzleOf(tx).update(t.proposals).set({ status: 'discarded' }).where(inArray(t.proposals.id, [...ids]));
  }

  async siblingReceivables(tx: Tx, proposalId: string): Promise<{ id: string; data: unknown }[]> {
    const lines = await drizzleOf(tx)
      .select({ id: t.proposals.id, data: t.proposals.data })
      .from(t.proposals)
      .where(and(eq(t.proposals.status, 'pending'), sql`${t.proposals.data} ->> 'transactionProposalId' = ${proposalId}`));
    return lines;
  }
}
