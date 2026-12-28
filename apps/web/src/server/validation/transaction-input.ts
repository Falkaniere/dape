import { z } from 'zod';

/** Categories: fixed list in code (the AI picks one or returns null). */
export const CATEGORIES = [
  'mercado', 'restaurantes', 'transporte', 'moradia', 'accounts', 'saude', 'educacao', 'lazer', 'compras', 'debts', 'outros',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const TRANSACTION_TYPES = ['expense', 'income', 'transfer', 'statement_payment', 'debt_payment', 'reversal'] as const;

/**
 * Input of `propose_transaction` (docs/plan.md §5): the SAME format for the manual form and for the AI.
 * All fields required; optionals are `T | null` (strict-mode requirement). Amounts, dates, installments
 * and interest arrive as TEXT and the core interprets them. No record-owner field.
 */
export const transactionInputSchema = z.strictObject({
  type: z.enum(TRANSACTION_TYPES),
  amount_text: z.string(),
  description: z.string(),
  date_text: z.string().nullable(),
  payment_method_id: z.string().nullable(),
  destination_id: z.string().nullable(),
  installments_text: z.string().nullable(),
  interest_text: z.string().nullable(),
  category: z.enum(CATEGORIES).nullable(),
  reversed_transaction_id: z.string().nullable(),
  link_id: z.string().nullable(),
  nickname_counterpart: z.string().nullable(),
});
export type TransactionInput = z.infer<typeof transactionInputSchema>;

/** The user may also use a category of their own; the AI only suggests the fixed ones. */
export type ManualTransactionInput = Omit<TransactionInput, 'category'> & { category: string | null };

/** Draft already interpreted by the core and stored in `proposals.data` (validated again on confirmation). */
export const proposalDataSchema = z.strictObject({
  type: z.enum(TRANSACTION_TYPES),
  amount: z.number().int().positive().nullable(),
  totalAmount: z.number().int().positive().nullable(),
  description: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  paymentMethodId: z.string().nullable(),
  paymentMethodType: z.enum(['account', 'card']).nullable(),
  destinationId: z.string().nullable(),
  installments: z.number().int().min(1).max(120),
  interestPpm: z.number().int().min(0).nullable(),
  category: z.string().nullable(),
  reversedId: z.string().nullable(),
  linkId: z.string().nullable(),
  linkType: z.enum(['statement', 'debt', 'bill', 'income', 'receivables']).nullable(),
  nicknameCounterpart: z.string().nullable(),
  source: z.enum(['manual', 'chat', 'photo', 'pdf', 'spreadsheet']),
  kind: z.enum(['transaction', 'receivables']),
  /** Only on `receivables` proposals: id of the transaction proposal it belongs to. */
  transactionProposalId: z.string().nullable(),
  /** Line extracted from a document: "PARC 03/10" text already read. */
  documentInstallment: z.object({ number: z.number().int(), total: z.number().int() }).nullable(),
  /** Month (due date) of the card statement the line was read from. */
  statementMonth: z.string().regex(/^\d{4}-\d{2}$/).nullable().default(null),
});
export type ProposalData = z.infer<typeof proposalDataSchema>;

export const UNREAD_FIELDS = ['date', 'installments', 'interest'] as const;
export type UnreadField = (typeof UNREAD_FIELDS)[number];

/** Starting values of the manual form, as the texts a person would type. The last three before `unread` have no text field: they are carried along. */
export interface TransactionDraft {
  type: 'expense' | 'income';
  amountText: string;
  description: string;
  dateText: string;
  paymentMethodId: string;
  installmentsText: string;
  interestText: string;
  category: string | null;
  linkId: string | null;
  nicknameCounterpart: string | null;
  /** Optional fields whose text could not be read: blank would be saved as a default, so the form requires them. */
  unread: UnreadField[];
}
