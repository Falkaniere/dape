import { hasClosed, leavingStatements, nationalBankHolidays } from '@dape/core';
import type { Cents, CivilDate, ReferenceMonth } from '@dape/core';
import type { UserClaims } from '../../ports/db-transaction-executor';
import type { PayStatementDependencies } from './pay-statement';
import { recordedStatement } from './pay-statement';

export interface StatementToConfirm {
  batchId: string;
  referenceMonth: ReferenceMonth;
  dueAt: CivilDate;
  amount: Cents;
}

/**
 * The closed statements just read that the projection still takes from the balance: only the user knows if they were paid.
 * One from before the first reported balance is history and is not asked about. Oldest first.
 */
export async function statementsToConfirm(
  { executor, batches, snapshot: reader, proposals: { clock } }: Pick<PayStatementDependencies, 'executor' | 'batches' | 'snapshot'> & { proposals: Pick<PayStatementDependencies['proposals'], 'clock'> },
  claims: UserClaims, batchIds: readonly string[],
): Promise<StatementToConfirm[]> {
  return executor.withUserDbTransaction(claims, async (tx) => {
    const today = clock.today();
    const { snapshot } = await reader.load(tx);
    const leaving = leavingStatements(snapshot, today, nationalBankHolidays).filter((f) => hasClosed(f.closesAt, today));
    const found = new Map<string, StatementToConfirm>();
    for (const batchId of new Set(batchIds)) {
      const read = recordedStatement((await batches.batchProposals(tx, batchId)) ?? []);
      const unpaid = leaving.find((f) => f.cardId === read?.cardId && f.referenceMonth === read.month);
      if (unpaid) found.set(`${unpaid.cardId}|${unpaid.referenceMonth}`, { batchId, referenceMonth: unpaid.referenceMonth, dueAt: unpaid.dueAt, amount: unpaid.owed });
    }
    return [...found.values()].sort((a, b) => (a.referenceMonth < b.referenceMonth ? -1 : 1));
  });
}
