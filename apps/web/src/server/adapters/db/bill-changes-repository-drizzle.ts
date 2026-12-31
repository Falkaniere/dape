import { eq } from 'drizzle-orm';
import type { BillChangesRepository, NewBillChange } from '../../ports/bill-changes-repository';
import type { Tx } from '../../ports/db-transaction-executor';
import * as t from './schema';
import { drizzleOf } from './with-user-db-transaction';

export class BillChangesRepositoryDrizzle implements BillChangesRepository {
  async rename(tx: Tx, billId: string, description: string): Promise<void> {
    await drizzleOf(tx).update(t.bills).set({ description }).where(eq(t.bills.id, billId));
  }

  async insert(tx: Tx, { id, billId, from, amount, dueDay }: NewBillChange): Promise<void> {
    await drizzleOf(tx).insert(t.billChanges).values({ id, billId, fromMonth: `${from}-01`, amountCents: BigInt(amount), dueDay } as never);
  }
}
