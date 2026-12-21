import type { UserClaims, DbTransactionExecutor } from '../ports/db-transaction-executor';
import type { RecentUsageCounter, RateLimit } from '../ports/rate-limit';

export const MESSAGES_BY_MINUTE = 10;
const ONE_MINUTE_MS = 60_000;

/** In-memory sliding window (per instance): blocks bursts without hitting the database. */
export class SlidingWindow {
  private readonly instants = new Map<string, number[]>();

  constructor(private readonly max: number, private readonly windowMs: number = ONE_MINUTE_MS) {}

  /** Records the attempt and says whether it fits. Blocked attempts do NOT take a slot in the window. */
  tryValue(key: string, nowMs: number): boolean {
    const recent = (this.instants.get(key) ?? []).filter((t) => nowMs - t < this.windowMs);
    if (recent.length >= this.max) {
      this.instants.set(key, recent);
      return false;
    }
    recent.push(nowMs);
    this.instants.set(key, recent);
    return true;
  }
}

/**
 * At most 10 messages per minute per user: in-memory window (fast, per instance) AND a count of `ai_usage` in the
 * last minute (holds across instances). The 11th message within the minute is blocked.
 */
export function createMessagesLimit(dep: {
  executor: DbTransactionExecutor;
  usage: RecentUsageCounter;
  nowMs?: () => number;
  max?: number;
}): RateLimit {
  const max = dep.max ?? MESSAGES_BY_MINUTE;
  const window = new SlidingWindow(max);
  const nowMs = dep.nowMs ?? Date.now;
  return {
    async allow(claims: UserClaims): Promise<boolean> {
      if (!window.tryValue(claims.sub, nowMs())) return false;
      const inDb = await dep.executor.withUserDbTransaction(claims, (tx) => dep.usage.usagesInLastMinute(tx));
      return inDb < max;
    },
  };
}
