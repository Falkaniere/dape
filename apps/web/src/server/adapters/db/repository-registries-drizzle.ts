import { eq } from 'drizzle-orm';
import type { Tx } from '../../ports/executor-transactional';
import type { TargetArchivable, InsertionRegistry, RepositoryRegistries } from '../../ports/repository-registries';
import { drizzleOf } from './with-user-transaction';
import * as t from './schema';

/**
 * Registry writes. `user_id` is never sent: the database default is the transaction's `auth.uid()`,
 * and RLS checks it. Values in cents go in as bigint.
 */
export class RepositoryRegistriesDrizzle implements RepositoryRegistries {
  async insert(tx: Tx, l: InsertionRegistry): Promise<void> {
    const db = drizzleOf(tx);
    const money = (v: number | null) => (v === null ? null : BigInt(v));
    switch (l.type) {
      case 'accounts':
        await db.insert(t.accounts).values({ id: l.id, name: l.name, type: l.account as never, entersInCash: l.entersInCash, entersInPosition: l.entersInPosition } as never);
        return;
      case 'cards':
        await db.insert(t.cards).values({ id: l.id, name: l.name, dayClosing: l.dayClosing, dayDueDate: l.dayDueDate, accountPaymentId: l.accountPaymentId } as never);
        return;
      case 'commitments':
        await db.insert(t.commitments).values({
          id: l.id, description: l.description, valueCents: BigInt(l.value), recurrence: l.recurrence as never,
          dayDueDate: l.dayDueDate, monthDueDate: l.monthDueDate, start: l.start, end: l.end,
        } as never);
        return;
      case 'debts':
        await db.insert(t.debts).values({
          id: l.id, type: l.debt, creditor: l.creditor, rateMonthlyPpm: l.rate, paymentPlannedCents: money(l.paymentPlanned),
          dayDueDate: l.dayDueDate, priority: l.priority,
        } as never);
        return;
      case 'incomes':
        await db.insert(t.incomes).values({
          id: l.id, type: l.income as never, description: l.description, valueCents: money(l.value), floorCents: money(l.floor),
          day: l.day, period: l.period === null ? null : `${l.period}-01`, start: l.start, end: l.end, accountId: l.accountId,
        } as never);
        return;
      case 'balances':
        await db.insert(t.balancesProvided).values({
          id: l.id, accountId: l.accountId, debtId: l.debtId, date: l.date, valueCents: BigInt(l.value), source: 'manual',
        } as never);
        return;
    }
  }

  async archive(tx: Tx, target: TargetArchivable, id: string, when: Date): Promise<boolean> {
    const db = drizzleOf(tx);
    const instant = when.toISOString();
    const result =
      target === 'account'
        ? await db.update(t.accounts).set({ archivedAt: instant }).where(eq(t.accounts.id, id)).returning({ id: t.accounts.id })
        : target === 'card'
          ? await db.update(t.cards).set({ archivedAt: instant }).where(eq(t.cards.id, id)).returning({ id: t.cards.id })
          : target === 'commitment'
            ? await db.update(t.commitments).set({ archivedAt: instant }).where(eq(t.commitments.id, id)).returning({ id: t.commitments.id })
            : await db.update(t.incomes).set({ archivedAt: instant }).where(eq(t.incomes.id, id)).returning({ id: t.incomes.id });
    return result.length > 0;
  }
}
