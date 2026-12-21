import type { Cents, ReferenceMonth, CivilDate, Ppm } from '@dape/core';
import type { Tx } from './db-transaction-executor';

/** Rows to insert. The `user_id` is NEVER here: the database fills it with the transaction's `auth.uid()`. */
export type RegistryInsert =
  | { type: 'accounts'; id: string; name: string; account: string; inCash: boolean; inPosition: boolean }
  | { type: 'cards'; id: string; name: string; closingDay: number; dueDay: number; paymentAccountId: string }
  | {
      type: 'bills'; id: string; description: string; amount: Cents; recurrence: string; dueDay: number;
      dueMonth: number | null; start: CivilDate; end: CivilDate | null;
    }
  | {
      type: 'debts'; id: string; debt: string; creditor: string; rate: Ppm | null; plannedPayment: Cents | null;
      dueDay: number | null; priority: number;
    }
  | {
      type: 'incomes'; id: string; income: string; description: string; amount: Cents | null; floor: Cents | null; day: number | null;
      referenceMonth: ReferenceMonth | null; start: CivilDate; end: CivilDate | null; accountId: string;
    }
  | { type: 'balances'; id: string; accountId: string | null; debtId: string | null; date: CivilDate; amount: Cents };

export type ArchivableTarget = 'account' | 'card' | 'bill' | 'income' | 'debt';

export interface RegistryRepository {
  insert(tx: Tx, line: RegistryInsert): Promise<void>;
  /** Archives (never deletes; a debt is settled on `when.today`). Returns false if the id does not exist OR belongs to another user (same answer). */
  archive(tx: Tx, target: ArchivableTarget, id: string, when: { now: Date; today: CivilDate }): Promise<boolean>;
}
