import { purchaseStatement } from '../calendar/purchase-statement';
import { referenceMonthOf, addMonths, lastValidDay } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { generateInstallments } from '../interest/generate-installments';
import type { Cents, CivilDate, Ppm } from '../types/brands';
import type { TransactionSnapshot, InstallmentSnapshot, Snapshot } from './snapshot';

export interface SimulatedPurchase {
  amount: Cents;
  nInstallments: number;
  rate: Ppm | null;
  paymentMethod: { accountId: string } | { cardId: string };
  date: CivilDate;
  /** Bought for someone else: owed to the bank, never the user's spending. */
  counterpart?: string | null;
}

export const ID_SIMULATED_PURCHASE = 'simulation';

/**
 * Snapshot with the virtual purchase. No math of its own: installments by `generateInstallments`, statement by `purchaseStatement`.
 * On the card, installments fall on the statements; on an account, the 1st installment is due on the `date` and the rest on the same day of the following months.
 */
export function applySimulatedPurchase(s: Snapshot, c: SimulatedPurchase): Snapshot {
  const holidays = nationalBankHolidays;
  const base = {
    id: ID_SIMULATED_PURCHASE, type: 'expense' as const, date: c.date, destinationAccountId: null, statementId: null, debtId: null,
    billId: null, referenceMonth: null, incomeId: null, receivableId: null, reversedId: null, nInstallments: c.nInstallments,
    source: 'simulation', externalId: null, description: 'Compra simulada', category: null, counterpart: c.counterpart ?? null,
  };

  if ('cardId' in c.paymentMethod) {
    const cardId = c.paymentMethod.cardId;
    const card = s.cards.find((x) => x.id === cardId);
    if (!card) throw new Error('Simulation card does not exist in the snapshot');
    const statement = purchaseStatement(c.date, card, s.statements.filter((f) => f.cardId === cardId), holidays);
    const generated = generateInstallments({ total: c.amount, n: c.nInstallments, rate: c.rate, firstReferenceMonth: statement.referenceMonth });
    const transaction: TransactionSnapshot = { ...base, amount: c.amount, totalAmount: generated.totalAmount, accountId: null, cardId };
    const installments: InstallmentSnapshot[] = generated.installments.map((p) => ({
      transactionId: ID_SIMULATED_PURCHASE, number: p.number, total: p.total, amount: p.amount, statementId: null, dueAt: null, referenceMonth: p.referenceMonth,
    }));
    return { ...s, transactions: [...s.transactions, transaction], installments: [...s.installments, ...installments] };
  }

  const accountId = c.paymentMethod.accountId;
  const generated = generateInstallments({ total: c.amount, n: c.nInstallments, rate: c.rate, firstReferenceMonth: referenceMonthOf(c.date) });
  const transaction: TransactionSnapshot = { ...base, amount: c.amount, totalAmount: generated.totalAmount, accountId, cardId: null };
  if (c.nInstallments === 1) return { ...s, transactions: [...s.transactions, transaction] };
  const day = Number(c.date.slice(8, 10));
  const installments: InstallmentSnapshot[] = generated.installments.map((p) => ({
    transactionId: ID_SIMULATED_PURCHASE, number: p.number, total: p.total, amount: p.amount, statementId: null,
    dueAt: p.number === 1 ? c.date : lastValidDay(addMonths(referenceMonthOf(c.date), p.number - 1), day), referenceMonth: p.referenceMonth,
  }));
  return { ...s, transactions: [...s.transactions, transaction], installments: [...s.installments, ...installments] };
}
