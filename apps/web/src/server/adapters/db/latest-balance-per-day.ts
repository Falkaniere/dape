interface BalanceRow {
  accountId: string | null;
  debtId: string | null;
  date: string;
}

/**
 * Keeps one anchor per account/debt and day: the last one reported (rows come ordered by creation).
 * Anchors are never edited, so a second balance on the same day is a correction of the first.
 */
export function latestBalancePerDay<T extends BalanceRow>(rowsByCreation: readonly T[]): T[] {
  return [...new Map(rowsByCreation.map((r) => [`${r.accountId}|${r.debtId}|${r.date}`, r])).values()];
}
