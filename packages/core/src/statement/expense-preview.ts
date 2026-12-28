import { referenceMonthOf } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { purchaseStatement } from '../calendar/purchase-statement';
import { ID_SIMULATED_PURCHASE, applySimulatedPurchase } from '../projection/apply-simulated-purchase';
import type { SimulatedPurchase } from '../projection/apply-simulated-purchase';
import type { HolidaysByYear, Snapshot } from '../projection/snapshot';
import { cents } from '../types/brands';
import type { Cents, CivilDate } from '../types/brands';
import { accountSpendingLines } from './account-spending';
import { categoryTotals } from './category-totals';
import { openSpending } from './open-spending';
import type { SpendingEstimates } from './spending-pace';
import { statementOutlook } from './statement-outlook';

export interface ExpensePreview {
  /** Due date of the statement the purchase, or its first installment, enters. Null outside a card. */
  dueAt: CivilDate | null;
  /** The first installment, interest included; the whole amount when paid at once. */
  installment: Cents;
  /** How much still fits in the open statement, without and with the purchase; null when the ceiling cannot be calculated. */
  fits: { before: Cents; after: Cents } | null;
  /** If the purchase goes in one of these categories, how much it goes over its ceiling. */
  overCeiling: { category: string; amount: Cents }[];
}

/** The lines the Gastos screen adds up by category. */
function spendingLines(s: Snapshot, today: CivilDate, holidaysByYear: HolidaysByYear) {
  const open = openSpending(s, today, holidaysByYear);
  return open.statements.length > 0 ? open.lines : accountSpendingLines(s, referenceMonthOf(today));
}

/** What changes if this expense is recorded. Nothing is: it is what the review card says before the user confirms. */
export function previewExpense(
  s: Snapshot, today: CivilDate, estimates: SpendingEstimates, ceilings: ReadonlyMap<string, Cents>, expense: SimulatedPurchase,
  holidaysByYear: HolidaysByYear = nationalBankHolidays,
): ExpensePreview {
  const after = applySimulatedPurchase(s, expense);
  const method = expense.paymentMethod;
  const card = 'cardId' in method ? s.cards.find((c) => c.id === method.cardId) : undefined;
  const [before, then] = [s, after].map((x) => statementOutlook(x, today, estimates, holidaysByYear));
  const own = spendingLines(after, today, holidaysByYear).filter((l) => l.transactionId === ID_SIMULATED_PURCHASE && l.kind === 'spending');
  const added = own.reduce((t, l) => t + l.amount, 0);
  return {
    dueAt: card === undefined ? null : purchaseStatement(expense.date, card, s.statements.filter((f) => f.cardId === card.id), holidaysByYear).dueAt,
    installment: after.installments.find((i) => i.transactionId === ID_SIMULATED_PURCHASE)?.amount ?? expense.amount,
    fits: before?.type === 'complete' && then?.type === 'complete' ? { before: before.left, after: then.left } : null,
    overCeiling: added === 0 ? [] : categoryTotals(spendingLines(s, today, holidaysByYear), ceilings).flatMap(({ category, left }) =>
      (category === null || left === null || left >= added ? [] : [{ category, amount: cents(added - left) }])),
  };
}
