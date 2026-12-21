import { eq } from 'drizzle-orm';
import type { CivilDate } from '@dape/core';
import type { Tx } from '../../ports/db-transaction-executor';
import type { ArchivableTarget, RegistryInsert, RegistryRepository } from '../../ports/registry-repository';
import { drizzleOf } from './with-user-db-transaction';
import * as t from './schema';

/**
 * Registry writes. The `user_id` is never sent: the database default is the transaction's `auth.uid()`,
 * and RLS checks it. Amounts in cents go in as bigint.
 */
export class RegistryRepositoryDrizzle implements RegistryRepository {
  async insert(tx: Tx, l: RegistryInsert): Promise<void> {
    const db = drizzleOf(tx);
    const money = (v: number | null) => (v === null ? null : BigInt(v));
    switch (l.type) {
      case 'accounts':
        await db.insert(t.accounts).values({ id: l.id, name: l.name, type: l.account as never, inCash: l.inCash, inPosition: l.inPosition } as never);
        return;
      case 'cards':
        await db.insert(t.cards).values({ id: l.id, name: l.name, closingDay: l.closingDay, dueDay: l.dueDay, paymentAccountId: l.paymentAccountId } as never);
        return;
      case 'bills':
        await db.insert(t.bills).values({
          id: l.id, description: l.description, amountCents: BigInt(l.amount), recurrence: l.recurrence as never,
          dueDay: l.dueDay, dueMonth: l.dueMonth, start: l.start, end: l.end,
        } as never);
        return;
      case 'debts':
        await db.insert(t.debts).values({
          id: l.id, type: l.debt, creditor: l.creditor, monthlyRatePpm: l.rate, plannedPaymentCents: money(l.plannedPayment),
          dueDay: l.dueDay, priority: l.priority,
        } as never);
        return;
      case 'incomes':
        await db.insert(t.incomes).values({
          id: l.id, type: l.income as never, description: l.description, amountCents: money(l.amount), floorCents: money(l.floor),
          day: l.day, referenceMonth: l.referenceMonth === null ? null : `${l.referenceMonth}-01`, start: l.start, end: l.end, accountId: l.accountId,
        } as never);
        return;
      case 'balances':
        await db.insert(t.reportedBalances).values({
          id: l.id, accountId: l.accountId, debtId: l.debtId, date: l.date, amountCents: BigInt(l.amount), source: 'manual',
        } as never);
        return;
    }
  }

  async archive(tx: Tx, target: ArchivableTarget, id: string, when: { now: Date; today: CivilDate }): Promise<boolean> {
    const db = drizzleOf(tx);
    const instant = when.now.toISOString();
    const result =
      target === 'account'
        ? await db.update(t.accounts).set({ archivedAt: instant }).where(eq(t.accounts.id, id)).returning({ id: t.accounts.id })
        : target === 'card'
          ? await db.update(t.cards).set({ archivedAt: instant }).where(eq(t.cards.id, id)).returning({ id: t.cards.id })
          : target === 'bill'
            ? await db.update(t.bills).set({ archivedAt: instant }).where(eq(t.bills.id, id)).returning({ id: t.bills.id })
            : target === 'debt'
              ? await db.update(t.debts).set({ paidOffAt: when.today }).where(eq(t.debts.id, id)).returning({ id: t.debts.id })
              : await db.update(t.incomes).set({ archivedAt: instant }).where(eq(t.incomes.id, id)).returning({ id: t.incomes.id });
    return result.length > 0;
  }
}
