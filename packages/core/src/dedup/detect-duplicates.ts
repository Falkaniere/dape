import { toEpochDays } from '../calendar/dates';
import type { Cents, CivilDate } from '../types/brands';
import type { TransactionSnapshot, InstallmentSnapshot } from '../projection/snapshot';

export interface Candidate {
  amount: Cents;
  date: CivilDate;
  accountId: string | null;
  cardId: string | null;
  source: string;
  externalId: string | null;
  installment: { number: number; total: number } | null;
}

export type Suspicion = { type: 'same_external_id' | 'likely' | 'known_installment'; transactionId: string };

const WINDOW_IN_DAYS = 3;
const PRIORITY: Readonly<Record<Suspicion['type'], number>> = { same_external_id: 0, known_installment: 1, likely: 2 };

function samePaymentMethod(c: Candidate, l: TransactionSnapshot): boolean {
  if (c.cardId !== null) return l.cardId === c.cardId;
  return c.accountId !== null && l.accountId === c.accountId;
}

function differenceDays(a: CivilDate, b: CivilDate): number {
  return Math.abs(toEpochDays(a) - toEpochDays(b));
}

/**
 * Duplicate suspicions. Never merges anything: only points.
 * - mesmo_id_externo: mesma origem + id externo (certa: bloqueia);
 * - likely: same exact amount, same payment method, date ±3 days;
 *   An installment line is not compared this way with an installment plan: only the number tells them apart;
 * - known_installment: "PARC n/total" equal to an existing installment of the same payment method, with the same amount.
 * The description is not part of the rule, and different amounts never produce `likely`.
 */
export function detectDuplicates(
  c: Candidate,
  existing: readonly TransactionSnapshot[],
  installments: readonly InstallmentSnapshot[],
): Suspicion[] {
  const found = new Map<string, Suspicion>();
  const record = (s: Suspicion): void => {
    found.set(`${s.type}|${s.transactionId}`, s);
  };

  for (const l of existing) {
    if (c.externalId !== null && l.externalId === c.externalId && l.source === c.source) {
      record({ type: 'same_external_id', transactionId: l.id });
    }
    if (!samePaymentMethod(c, l)) continue;
    if (c.installment !== null) {
      const knownItem = installments.some(
        (p) => p.transactionId === l.id && p.number === c.installment?.number && p.total === c.installment.total && p.amount === c.amount,
      );
      if (knownItem) record({ type: 'known_installment', transactionId: l.id });
    }
    const bothInstallments = c.installment !== null && l.nInstallments > 1;
    if (!bothInstallments && l.totalAmount === c.amount && differenceDays(l.date, c.date) <= WINDOW_IN_DAYS) {
      record({ type: 'likely', transactionId: l.id });
    }
  }

  return [...found.values()].sort(
    (a, b) => PRIORITY[a.type] - PRIORITY[b.type] || (a.transactionId < b.transactionId ? -1 : a.transactionId > b.transactionId ? 1 : 0),
  );
}
