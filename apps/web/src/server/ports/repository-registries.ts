import type { Cents, Period, DateCivil, Ppm } from '@dape/core';
import type { Tx } from './executor-transactional';

/** Rows to insert. The `user_id` is NEVER here: the database fills it with the transaction's `auth.uid()`. */
export type InsertionRegistry =
  | { type: 'accounts'; id: string; name: string; account: string; entersInCash: boolean; entersInPosition: boolean }
  | { type: 'cards'; id: string; name: string; dayClosing: number; dayDueDate: number; accountPaymentId: string }
  | {
      type: 'commitments'; id: string; description: string; value: Cents; recurrence: string; dayDueDate: number;
      monthDueDate: number | null; start: DateCivil; end: DateCivil | null;
    }
  | {
      type: 'debts'; id: string; debt: string; creditor: string; rate: Ppm | null; paymentPlanned: Cents | null;
      dayDueDate: number | null; priority: number;
    }
  | {
      type: 'incomes'; id: string; income: string; description: string; value: Cents | null; floor: Cents | null; day: number | null;
      period: Period | null; start: DateCivil; end: DateCivil | null; accountId: string;
    }
  | { type: 'balances'; id: string; accountId: string | null; debtId: string | null; date: DateCivil; value: Cents };

export type TargetArchivable = 'account' | 'card' | 'commitment' | 'income';

export interface RepositoryRegistries {
  insert(tx: Tx, line: InsertionRegistry): Promise<void>;
  /** Archives (never deletes). Returns false if the id does not exist OR belongs to another user (same answer). */
  archive(tx: Tx, target: TargetArchivable, id: string, when: Date): Promise<boolean>;
}
