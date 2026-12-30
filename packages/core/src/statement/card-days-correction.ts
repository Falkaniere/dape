import { addMonths } from '../calendar/dates';
import { purchaseStatement, statementDefaultDates } from '../calendar/purchase-statement';
import type { CardDays, KnownStatement } from '../calendar/purchase-statement';
import type { HolidaysByYear, InstallmentSnapshot, Snapshot, TransactionSnapshot } from '../projection/snapshot';
import type { CivilDate, ReferenceMonth } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';
import { READ_FROM_DOCUMENT } from './read-from-document';
import { paymentsAfterClosing } from './statement-departures';
import { statementLines } from './statement-lines';

export interface CardDaysCorrection {
  /** Stored statements whose dates change. */
  statements: { id: string; closesAt: CivilDate; dueAt: CivilDate }[];
  /** Installments (a purchase paid in full has one) that go to another statement. */
  moves: { transactionId: string; number: number; referenceMonth: ReferenceMonth }[];
  /** Statements that the moved installments need and that are not stored yet. */
  newStatements: { referenceMonth: ReferenceMonth; closesAt: CivilDate; dueAt: CivilDate }[];
}

/**
 * Why nothing changes. `paid_statement`: today's purchases would enter it. `recorded_payment`: the statement has a payment and
 * would gain or lose charges, so the payment would stay with the wrong ones. `refund`: it would leave the statement of its purchase.
 */
export interface CardDaysRefusal {
  type: 'paid_statement' | 'recorded_payment' | 'refund';
  referenceMonth: ReferenceMonth;
}

function monthsBetween(from: ReferenceMonth, to: ReferenceMonth): number {
  return (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
}

/** Month of each refund of the card: it is not stored, it follows the date of the refund. */
function refundMonths(s: Snapshot, cardId: string, holidaysByYear: HolidaysByYear): Map<string, ReferenceMonth> {
  const refunds = new Set(s.transactions.filter((t) => t.type === 'reversal').map((t) => t.id));
  return new Map(statementLines(s, holidaysByYear).filter((l) => l.cardId === cardId && refunds.has(l.transactionId)).map((l) => [l.transactionId, l.referenceMonth]));
}

/**
 * What changes when the closing and due days of a card were wrong. A statement paid after its closing is what happened, so
 * it keeps its dates and purchases. A purchase whose month did not come from its date stays too: read from a document, or
 * in `printed`, the transactions whose statement came printed with them (a photo of a statement).
 * The others are placed again by their date, and later installments move along. Amounts never change.
 */
export function cardDaysCorrection(
  s: Snapshot, cardId: string, days: CardDays, today: CivilDate, holidaysByYear: HolidaysByYear, printed: ReadonlySet<string> = new Set(),
): Result<CardDaysCorrection, CardDaysRefusal> {
  const card = s.cards.find((c) => c.id === cardId);
  if (!card) throw new Error('Card does not exist in the snapshot');
  const before = s.statements.filter((f) => f.cardId === cardId);
  const paid = new Set(before.filter((f) => paymentsAfterClosing(s, f.id).length > 0).map((f) => f.referenceMonth));
  const datesOf = (month: ReferenceMonth) => statementDefaultDates(month, days, holidaysByYear(Number(month.slice(0, 4))));
  const after: KnownStatement[] = before.map((f) => (paid.has(f.referenceMonth) ? f : { ...f, ...datesOf(f.referenceMonth) }));

  const openByDays = purchaseStatement(today, days, [], holidaysByYear).referenceMonth;
  if (paid.has(openByDays)) return failure({ type: 'paid_statement', referenceMonth: openByDays });

  const installments = new Map<string, InstallmentSnapshot[]>();
  for (const i of s.installments) installments.set(i.transactionId, [...(installments.get(i.transactionId) ?? []), i]);
  const movesOf = (purchase: TransactionSnapshot): CardDaysCorrection['moves'] => {
    const stored = [...(installments.get(purchase.id) ?? [])].sort((a, b) => a.number - b.number);
    const [first] = stored;
    if (first === undefined || paid.has(first.referenceMonth) || READ_FROM_DOCUMENT.has(purchase.source) || printed.has(purchase.id)) return [];
    // A plan registered midway starts at a later installment.
    const ofDate = purchaseStatement(purchase.date, card, before, holidaysByYear).referenceMonth;
    if (addMonths(ofDate, first.number - 1) !== first.referenceMonth) return [];
    const target = purchaseStatement(purchase.date, days, after, holidaysByYear).referenceMonth;
    const shift = monthsBetween(ofDate, target);
    if (shift === 0 || stored.some((i) => paid.has(addMonths(i.referenceMonth, shift)))) return [];
    return stored.map((i) => ({ transactionId: purchase.id, number: i.number, referenceMonth: addMonths(i.referenceMonth, shift) }));
  };
  const moves = s.transactions.filter((t) => t.type === 'expense' && t.cardId === cardId).flatMap(movesOf);
  const monthBefore = new Map(s.installments.map((i) => [`${i.transactionId}|${i.number}`, i.referenceMonth]));
  const touched = new Set(moves.flatMap((m) => [monthBefore.get(`${m.transactionId}|${m.number}`) as ReferenceMonth, m.referenceMonth]));

  const refundsBefore = refundMonths(s, cardId, holidaysByYear);
  const corrected: Snapshot = {
    ...s, cards: s.cards.map((c) => (c.id === cardId ? { ...c, ...days } : c)),
    statements: s.statements.map((f) => ({ ...f, ...after.find((a) => a.id === f.id) })),
  };
  const moving = new Set(moves.map((m) => m.transactionId));
  for (const [id, month] of refundMonths(corrected, cardId, holidaysByYear)) {
    const from = refundsBefore.get(id) as ReferenceMonth;
    if (from === month) continue;
    const purchaseId = s.transactions.find((t) => t.id === id)?.reversedId as string;
    if (!moving.has(purchaseId) && (installments.get(purchaseId) ?? []).some((i) => i.referenceMonth === from)) return failure({ type: 'refund', referenceMonth: from });
    touched.add(from).add(month);
  }
  const withPayment = before.filter((f) => s.transactions.some((t) => t.type === 'statement_payment' && t.statementId === f.id)).map((f) => f.referenceMonth);
  const [inTheWay] = withPayment.filter((month) => touched.has(month)).sort();
  if (inTheWay !== undefined) return failure({ type: 'recorded_payment', referenceMonth: inTheWay });

  const known = new Set(before.map((f) => f.referenceMonth));
  const missing = [...new Set(moves.map((m) => m.referenceMonth))].filter((m) => !known.has(m)).sort();
  return ok({
    statements: after.filter((f, i) => f.closesAt !== before[i]?.closesAt || f.dueAt !== before[i]?.dueAt).map(({ id, closesAt, dueAt }) => ({ id, closesAt, dueAt })),
    moves,
    newStatements: missing.map((referenceMonth) => ({ referenceMonth, ...datesOf(referenceMonth) })),
  });
}
