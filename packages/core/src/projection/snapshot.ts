import type { InvoiceKnown } from '../calendar/purchase-invoice';
import type { Receivable } from '../occurrences/receivable';
import type { Commitment } from '../occurrences/commitments';
import type { Income } from '../occurrences/incomes';
import type { Cents, Period, DateCivil, Ppm } from '../types/brands';

/** Types only: the snapshot of the user's data that the core receives (current entries only). */

export type TypeEntry =
  | 'expense'
  | 'revenue'
  | 'transfer'
  | 'payment_invoice'
  | 'payment_debt'
  | 'reversal';

export type TypeAccount = 'checking' | 'savings' | 'money' | 'reserve' | 'investment';

export interface AccountSnapshot {
  id: string;
  name: string;
  type: TypeAccount;
  entersInCash: boolean;
  entersInPosition: boolean;
}

export interface BalanceProvided {
  accountId: string | null;
  debtId: string | null;
  date: DateCivil;
  value: Cents;
}

export interface CardSnapshot {
  id: string;
  name: string;
  dayClosing: number;
  dayDueDate: number;
  accountPaymentId: string;
}

export type InvoiceSnapshot = InvoiceKnown & { cardId: string; totalProvided: Cents | null };

export interface EntrySnapshot {
  id: string;
  type: TypeEntry;
  value: Cents;
  valueTotal: Cents;
  date: DateCivil;
  accountId: string | null;
  cardId: string | null;
  accountDestinationId: string | null;
  invoiceId: string | null;
  debtId: string | null;
  commitmentId: string | null;
  period: Period | null;
  incomeId: string | null;
  receivableId: string | null;
  reversesId: string | null;
  nInstallments: number;
  source: string;
  idExternal: string | null;
  description: string;
}

export interface InstallmentSnapshot {
  entryId: string;
  number: number;
  total: number;
  value: Cents;
  invoiceId: string | null;
  dueAt: DateCivil | null;
  period: Period;
}

export interface DebtSnapshot {
  id: string;
  description: string;
  rate: Ppm | null;
  paymentPlanned: Cents | null;
  dayDueDate: number | null;
  priority: number;
  settledAt: DateCivil | null;
}

export interface Snapshot {
  accounts: AccountSnapshot[];
  balancesProvided: BalanceProvided[];
  cards: CardSnapshot[];
  invoices: InvoiceSnapshot[];
  entries: EntrySnapshot[];
  installments: InstallmentSnapshot[];
  commitments: Commitment[];
  incomes: Income[];
  receivable: Receivable[];
  debts: DebtSnapshot[];
}

export type HolidaysByYear = (year: number) => ReadonlySet<DateCivil>;
