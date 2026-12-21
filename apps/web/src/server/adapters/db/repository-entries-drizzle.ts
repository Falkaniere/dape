import { eq } from 'drizzle-orm';
import type { Tx } from '../../ports/executor-transactional';
import type { NewInvoice, NewInstallment, NewEntry, RepositoryEntries, ResultUndo } from '../../ports/repository-entries';
import { drizzleOf } from './with-user-transaction';
import * as t from './schema';

export class RepositoryEntriesDrizzle implements RepositoryEntries {
  async insert(tx: Tx, l: NewEntry, installments: NewInstallment[], invoicesNew: NewInvoice[]): Promise<void> {
    const db = drizzleOf(tx);
    if (invoicesNew.length > 0) {
      await db.insert(t.invoices).values(
        invoicesNew.map((f) => ({ id: f.id, cardId: f.cardId, period: `${f.period}-01`, closesAt: f.closesAt, dueAt: f.dueAt })) as never,
      );
    }
    await db.insert(t.entries).values({
      id: l.id, type: l.type as never, valueCents: BigInt(l.value), valueTotalCents: BigInt(l.valueTotal), date: l.date,
      description: l.description, category: l.category, accountId: l.accountId, cardId: l.cardId, accountDestinationId: l.accountDestinationId,
      invoiceId: l.invoiceId, debtId: l.debtId, commitmentId: l.commitmentId, incomeId: l.incomeId,
      period: l.period === null ? null : `${l.period}-01`, reversesId: l.reversesId, installments: l.installments,
      interestPpm: l.interestPpm, source: l.source as never, proposalId: l.proposalId, documentId: l.documentId, idDuplicate: l.idDuplicate,
    } as never);
    if (installments.length > 0) {
      // A single statement: the sum of the installments is checked at commit.
      await db.insert(t.installments).values(
        installments.map((p) => ({
          id: p.id, entryId: p.entryId, number: p.number, total: p.total, valueCents: BigInt(p.value),
          invoiceId: p.invoiceId, dueAt: p.dueAt, period: `${p.period}-01`,
        })) as never,
      );
    }
  }

  async undo(tx: Tx, id: string, when: Date): Promise<ResultUndo> {
    const db = drizzleOf(tx);
    const [current] = await db.select({ undoneAt: t.entries.undoneAt }).from(t.entries).where(eq(t.entries.id, id));
    if (!current) return 'not_found';
    if (current.undoneAt !== null) return 'already_undone';
    await db.update(t.entries).set({ undoneAt: when.toISOString() }).where(eq(t.entries.id, id));
    return 'undone';
  }

  async findOrCreateCounterparty(tx: Tx, nickname: string, idNew: string): Promise<string> {
    const db = drizzleOf(tx);
    const existing = await db.select({ id: t.counterparties.id, nickname: t.counterparties.nickname }).from(t.counterparties);
    const finding = existing.find((x) => x.nickname.toLowerCase() === nickname.toLowerCase());
    if (finding) return finding.id;
    await db.insert(t.counterparties).values({ id: idNew, nickname } as never);
    return idNew;
  }

  async insertReceivable(tx: Tx, a: { id: string; counterpartyId: string; entryId: string; value: number | null }): Promise<void> {
    await drizzleOf(tx).insert(t.receivable).values({
      id: a.id, counterpartyId: a.counterpartyId, entryId: a.entryId, valueCents: a.value === null ? null : BigInt(a.value),
    } as never);
  }
}
