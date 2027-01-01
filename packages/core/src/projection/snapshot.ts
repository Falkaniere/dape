import type { KnownStatement } from '../calendar/purchase-statement';
import type { Receivable } from '../occurrences/receivables';
import type { Bill } from '../occurrences/bills';
import type { Income } from '../occurrences/incomes';
import type { Cents, ReferenceMonth, CivilDate, Ppm } from '../types/brands';

/** Types only: the snapshot of the user's data that the core receives (current transactions only). */

export type TransactionType =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'statement_payment'
  | 'debt_payment'
  | 'reversal';

export type AccountType = 'checking' | 'savings' | 'cash' | 'reserve' | 'investment';

export interface AccountSnapshot {
  id: string;
  name: string;
  type: AccountType;
  inCash: boolean;
  inPosition: boolean;
}

export interface ReportedBalance {
  accountId: string | null;
  debtId: string | null;
  date: CivilDate;
  amount: Cents;
}

export interface CardSnapshot {
  id: string;
  name: string;
  closingDay: number;
  dueDay: number;
  paymentAccountId: string;
  /** An archived card keeps its past statements but receives no new purchases. */
  archived: boolean;
}

export type StatementSnapshot = KnownStatement & { cardId: string; reportedTotal: Cents | null };

export interface TransactionSnapshot {
  id: string;
  type: TransactionType;
  amount: Cents;
  totalAmount: Cents;
  date: CivilDate;
  accountId: string | null;
  cardId: string | null;
  destinationAccountId: string | null;
  statementId: string | null;
  debtId: string | null;
  billId: string | null;
  referenceMonth: ReferenceMonth | null;
  incomeId: string | null;
  receivableId: string | null;
  reversedId: string | null;
  nInstallments: number;
  source: string;
  /** Read from a photo of a card statement: the source alone does not tell it from a photo of a receipt. */
  printedOnStatement?: boolean;
  externalId: string | null;
  description: string;
  category: string | null;
  /** Nickname of who the purchase belongs to; null when it is the user's own. */
  counterpart: string | null;
}

export interface InstallmentSnapshot {
  transactionId: string;
  number: number;
  total: number;
  amount: Cents;
  statementId: string | null;
  dueAt: CivilDate | null;
  referenceMonth: ReferenceMonth;
}

export interface DebtSnapshot {
  id: string;
  description: string;
  rate: Ppm | null;
  plannedPayment: Cents | null;
  dueDay: number | null;
  priority: number;
  paidOffAt: CivilDate | null;
}

export interface Snapshot {
  accounts: AccountSnapshot[];
  reportedBalances: ReportedBalance[];
  cards: CardSnapshot[];
  statements: StatementSnapshot[];
  transactions: TransactionSnapshot[];
  installments: InstallmentSnapshot[];
  bills: Bill[];
  incomes: Income[];
  receivables: Receivable[];
  debts: DebtSnapshot[];
}

export type HolidaysByYear = (year: number) => ReadonlySet<CivilDate>;
