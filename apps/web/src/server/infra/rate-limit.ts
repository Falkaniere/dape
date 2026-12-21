import type { ClaimsUser, ExecutorTransactional } from '../ports/executor-transactional';
import type { UsageRecentCounter, RateLimit } from '../ports/rate-limit';

export const MESSAGES_BY_MINUTE = 10;
const UM_MINUTE_MS = 60_000;

/** In-memory sliding window (per instance): blocks bursts without hitting the database. */
export class WindowSliding {
  private readonly instants = new Map<string, number[]>();

  constructor(private readonly max: number, private readonly windowMs: number = UM_MINUTE_MS) {}

  /** Records the attempt and says whether it fits. Blocked attempts do NOT take a spot in the window. */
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
 * Maximum of 10 messages per minute per user: in-memory window (fast, per instance) AND a count of `usage_ai` in the
 * last minute (holds across instances). The 11th message in the minute is blocked.
 */
export function messagesCreateLimit(dep: {
  executor: ExecutorTransactional;
  usage: UsageRecentCounter;
  nowMs?: () => number;
  max?: number;
}): RateLimit {
  const max = dep.max ?? MESSAGES_BY_MINUTE;
  const window = new WindowSliding(max);
  const nowMs = dep.nowMs ?? Date.now;
  return {
    async allow(claims: ClaimsUser): Promise<boolean> {
      if (!window.tryValue(claims.sub, nowMs())) return false;
      const inBank = await dep.executor.withUserTransaction(claims, (tx) => dep.usage.usesInLastMinute(tx));
      return inBank < max;
    },
  };
}
