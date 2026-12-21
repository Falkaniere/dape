import type { ClaimsUser, Tx } from './executor-transactional';

/** Per-user message limit. `false` = over the limit (the route answers 429). */
export interface RateLimit {
  allow(claims: ClaimsUser): Promise<boolean>;
}

/** How many AI calls the transaction's user made in the last minute (rows of `usage_ai`): holds across instances. */
export interface UsageRecentCounter {
  usesInLastMinute(tx: Tx): Promise<number>;
}
