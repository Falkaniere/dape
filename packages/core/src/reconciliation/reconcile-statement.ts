import { nationalBankHolidays } from '../calendar/holidays';
import { cents } from '../types/brands';
import type { Cents } from '../types/brands';
import { calculatedStatements } from '../projection/effects';
import type { Snapshot } from '../projection/snapshot';

/**
 * Compares the calculated total (sum of the statement's installments, minus reversals) with the total reported by the bank.
 * `difference` = reported − calculated (null if there is no reported total). Unknown statement → zeros.
 */
export function reconcileStatement(
  statementId: string,
  s: Snapshot,
): { calculated: Cents; reported: Cents | null; difference: Cents | null } {
  const statement = s.statements.find((f) => f.id === statementId);
  if (!statement) return { calculated: cents(0), reported: null, difference: null };
  const calculatedStatement = calculatedStatements(s, nationalBankHolidays).find(
    (f) => f.cardId === statement.cardId && f.referenceMonth === statement.referenceMonth,
  );
  const calculated = calculatedStatement?.total ?? cents(0);
  const reported = statement.reportedTotal;
  return { calculated, reported, difference: reported === null ? null : cents(reported - calculated) };
}
