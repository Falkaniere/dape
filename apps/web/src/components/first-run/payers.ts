/** The accounts that can pay a card. Paid from the reserve, it would have no ceiling, so the reserve is only offered when it is all there is. */
export function payersOf<T extends { inCash: boolean }>(accounts: readonly T[]): T[] {
  const everyday = accounts.filter((a) => a.inCash);
  return everyday.length > 0 ? everyday : [...accounts];
}
