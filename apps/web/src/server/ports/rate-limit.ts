import type { UserClaims, Tx } from './db-transaction-executor';

/** Per-user message limit. `false` = over the limit (the route answers 429). */
export interface RateLimit {
  allow(claims: UserClaims): Promise<boolean>;
}

/** How many AI calls the transaction's user made in the last minute (`ai_usage` rows): holds across instances. */
export interface RecentUsageCounter {
  usagesInLastMinute(tx: Tx): Promise<number>;
}
