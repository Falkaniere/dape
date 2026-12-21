import { periodOf } from '@dape/core';
import type { Tx } from '../../ports/executor-transactional';
import type { Clock } from '../../ports/clock';
import type { UsageDetail, RepositoryUsageAi } from '../../ports/repository-usage-ai';

export const TERMS_VERSION = 'v1';

export interface UsageDependencies {
  usage: RepositoryUsageAi;
  clock: Clock;
}

export type RefusalReason = 'without_consent' | 'month_limit';

/** Checks the current consent (terms at the current version, not revoked). */
export async function verifyConsent(dep: UsageDependencies, tx: Tx): Promise<boolean> {
  return dep.usage.consentCurrent(tx, TERMS_VERSION);
}

/** The first day of the month of "today" (São Paulo), as `yyyy-mm-01`. */
function usageMonth(dep: UsageDependencies): string {
  return `${periodOf(dep.clock.today())}-01`;
}

/** Reserves the maximum cost before calling the AI. Without consent or with the limit exceeded, nothing is reserved. */
export async function reserveUsage(
  dep: UsageDependencies, tx: Tx, costMaxMicrousd: number,
): Promise<{ ok: true; reserved: number } | { ok: false; reason: RefusalReason }> {
  if (!(await verifyConsent(dep, tx))) return { ok: false, reason: 'without_consent' };
  const reserved = await dep.usage.reserve(tx, usageMonth(dep), costMaxMicrousd);
  return reserved ? { ok: true, reserved: costMaxMicrousd } : { ok: false, reason: 'month_limit' };
}

/** Records the real cost and releases the difference from the reservation. */
export async function fixUsage(dep: UsageDependencies, tx: Tx, reserved: number, real: number, detail: UsageDetail): Promise<void> {
  await dep.usage.fix(tx, usageMonth(dep), reserved, real, detail);
}

export type ResultWithUsage<T> = { ok: true; value: T } | { ok: false; reason: RefusalReason };

/**
 * AI gate: consent → reservation → call → settlement (or full release if the call fails).
 * The `call` function only runs if the gate opens: refusal = zero AI calls.
 */
export async function withUsageControl<T>(
  dep: UsageDependencies, tx: Tx, costMaxMicrousd: number,
  call: () => Promise<{ value: T; costRealMicrousd: number; detail: UsageDetail }>,
  detailInErrorCase: UsageDetail,
): Promise<ResultWithUsage<T>> {
  const reserve = await reserveUsage(dep, tx, costMaxMicrousd);
  if (!reserve.ok) return reserve;
  try {
    const r = await call();
    await fixUsage(dep, tx, reserve.reserved, r.costRealMicrousd, r.detail);
    return { ok: true, value: r.value };
  } catch (error) {
    await fixUsage(dep, tx, reserve.reserved, 0, detailInErrorCase);
    throw error;
  }
}
