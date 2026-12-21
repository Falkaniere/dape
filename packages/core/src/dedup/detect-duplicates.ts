import { forDaysEpoch } from '../calendar/dates';
import type { Cents, DateCivil } from '../types/brands';
import type { EntrySnapshot, InstallmentSnapshot } from '../projection/snapshot';

export interface Candidate {
  value: Cents;
  date: DateCivil;
  accountId: string | null;
  cardId: string | null;
  source: string;
  idExternal: string | null;
  installment: { number: number; total: number } | null;
}

export type Suspicious = { type: 'same_id_external' | 'likely' | 'installment_known'; entryId: string };

const WINDOW_IN_DAYS = 3;
const Priority: Readonly<Record<Suspicious['type'], number>> = { same_id_external: 0, installment_known: 1, likely: 2 };

function sameMethod(c: Candidate, l: EntrySnapshot): boolean {
  if (c.cardId !== null) return l.cardId === c.cardId;
  return c.accountId !== null && l.accountId === c.accountId;
}

function differenceDays(a: DateCivil, b: DateCivil): number {
  return Math.abs(forDaysEpoch(a) - forDaysEpoch(b));
}

/**
 * Duplicate suspicions. It never merges anything: it only points.
 * - mesmo_id_externo: mesma origem + id externo (certa: bloqueia);
 * - provavel: mesmo valor exato, mesmo meio, data ±3 dias;
 * - installment_known: "PARC n/total" equal to an existing installment of the same method, with the same value.
 * The description is not part of the rule, and different values never generate `probable`.
 */
export function detectDuplicates(
  c: Candidate,
  existing: readonly EntrySnapshot[],
  installments: readonly InstallmentSnapshot[],
): Suspicious[] {
  const found = new Map<string, Suspicious>();
  const record = (s: Suspicious): void => {
    found.set(`${s.type}|${s.entryId}`, s);
  };

  for (const l of existing) {
    if (c.idExternal !== null && l.idExternal === c.idExternal && l.source === c.source) {
      record({ type: 'same_id_external', entryId: l.id });
    }
    if (!sameMethod(c, l)) continue;
    if (c.installment !== null) {
      const known = installments.some(
        (p) => p.entryId === l.id && p.number === c.installment?.number && p.total === c.installment.total && p.value === c.value,
      );
      if (known) record({ type: 'installment_known', entryId: l.id });
    }
    if (l.valueTotal === c.value && differenceDays(l.date, c.date) <= WINDOW_IN_DAYS) {
      record({ type: 'likely', entryId: l.id });
    }
  }

  return [...found.values()].sort(
    (a, b) => Priority[a.type] - Priority[b.type] || (a.entryId < b.entryId ? -1 : a.entryId > b.entryId ? 1 : 0),
  );
}
