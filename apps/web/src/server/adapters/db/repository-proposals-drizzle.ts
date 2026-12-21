import { and, eq, sql } from 'drizzle-orm';
import type { Tx } from '../../ports/executor-transactional';
import type { NewProposal, ProposalBlocked, RepositoryProposals } from '../../ports/repository-proposals';
import { drizzleOf } from './with-user-transaction';
import * as t from './schema';

export class RepositoryProposalsDrizzle implements RepositoryProposals {
  async insert(tx: Tx, p: NewProposal): Promise<void> {
    await drizzleOf(tx).insert(t.proposals).values({
      id: p.id, status: 'pending', data: p.data, fieldsMissing: p.fieldsMissing,
      suspiciousDuplicateOf: p.suspiciousDuplicateOf, batchId: p.batchId ?? null, messageId: p.messageId ?? null,
    } as never);
  }

  async block(tx: Tx, id: string): Promise<ProposalBlocked | null> {
    const [p] = await drizzleOf(tx).select().from(t.proposals).where(eq(t.proposals.id, id)).for('update');
    return p ? { id: p.id, status: p.status, data: p.data, fieldsMissing: p.fieldsMissing, entryId: p.entryId } : null;
  }

  async markConfirmed(tx: Tx, id: string, entryId: string): Promise<void> {
    await drizzleOf(tx).update(t.proposals).set({ status: 'confirmed', entryId }).where(eq(t.proposals.id, id));
  }

  async siblingsReceivable(tx: Tx, proposalId: string): Promise<{ id: string; data: unknown }[]> {
    const lines = await drizzleOf(tx)
      .select({ id: t.proposals.id, data: t.proposals.data })
      .from(t.proposals)
      .where(and(eq(t.proposals.status, 'pending'), sql`${t.proposals.data} ->> 'entryIdProposal' = ${proposalId}`));
    return lines;
  }
}
