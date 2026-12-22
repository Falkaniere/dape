import { referenceMonthOf } from '@dape/core';
import type { Tx } from '../../ports/db-transaction-executor';
import type { Clock } from '../../ports/clock';
import type { UsageDetail, AiUsageRepository } from '../../ports/ai-usage-repository';
import type { EntitlementRepository } from '../../ports/entitlement-repository';
import { accessRefusal } from '../billing/messages';
import type { AccessRefusal } from '../billing/messages';

export const TERMS_VERSION = 'v1';

export interface UsageDependencies {
  usage: AiUsageRepository;
  clock: Clock;
  /** Present only while billing is on: plan access and the plan's AI cap replace the preference cap. */
  billing?: EntitlementRepository | null;
}

export type RefusalReason = 'no_consent' | 'monthly_limit' | AccessRefusal;

/** Checks the current consent (terms at the current version, not revoked). */
export async function verifyConsent(dep: UsageDependencies, tx: Tx): Promise<boolean> {
  return dep.usage.currentConsent(tx, TERMS_VERSION);
}

/** The first day of the month of "today" (São Paulo), as `yyyy-mm-01`. */
function usageMonth(dep: UsageDependencies): string {
  return `${referenceMonthOf(dep.clock.today())}-01`;
}

/** Reserves the maximum cost before calling the AI. Without access, consent or room under the limit, nothing is reserved. */
export async function reserveUsage(
  dep: UsageDependencies, tx: Tx, costMaxMicrousd: number,
): Promise<{ ok: true; reserved: number } | { ok: false; reason: RefusalReason }> {
  if (dep.billing) {
    const entitlement = await dep.billing.current(tx);
    if (entitlement.access === 'read_only') return { ok: false, reason: accessRefusal(entitlement) };
  }
  if (!(await verifyConsent(dep, tx))) return { ok: false, reason: 'no_consent' };
  const reserved = dep.billing
    ? await dep.billing.reserveAiCost(tx, usageMonth(dep), costMaxMicrousd)
    : await dep.usage.reserve(tx, usageMonth(dep), costMaxMicrousd);
  return reserved ? { ok: true, reserved: costMaxMicrousd } : { ok: false, reason: 'monthly_limit' };
}

/** Records the real cost and releases the difference from the reservation. */
export async function settleUsage(dep: UsageDependencies, tx: Tx, reserved: number, real: number, detail: UsageDetail): Promise<void> {
  await dep.usage.settle(tx, usageMonth(dep), reserved, real, detail);
}

export type ResultWithUsage<T> = { ok: true; value: T } | { ok: false; reason: RefusalReason };

/**
 * AI gate: consent → reservation → call → settlement (or full release if the call fails).
 * The `call` function only runs if the gate opens: refusal = zero AI calls.
 */
export async function withUsageControl<T>(
  dep: UsageDependencies, tx: Tx, costMaxMicrousd: number,
  call: () => Promise<{ amount: T; costRealMicrousd: number; detail: UsageDetail }>,
  errorDetail: UsageDetail,
): Promise<ResultWithUsage<T>> {
  const reserve = await reserveUsage(dep, tx, costMaxMicrousd);
  if (!reserve.ok) return reserve;
  try {
    const r = await call();
    await settleUsage(dep, tx, reserve.reserved, r.costRealMicrousd, r.detail);
    return { ok: true, value: r.amount };
  } catch (error) {
    await settleUsage(dep, tx, reserve.reserved, 0, errorDetail);
    throw error;
  }
}
