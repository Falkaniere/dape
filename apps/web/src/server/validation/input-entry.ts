import { z } from 'zod';

/** Categories: a fixed list in the code (the AI picks one or returns null). */
export const Categories = [
  'market', 'restaurants', 'transport', 'housing', 'accounts', 'health', 'education', 'leisure', 'purchases', 'debts', 'other',
] as const;
export type Category = (typeof Categories)[number];

export const ENTRY_TYPES = ['expense', 'revenue', 'transfer', 'payment_invoice', 'payment_debt', 'reversal'] as const;

/**
 * Input of `propose_entry` (docs/plano.md §5): the SAME format for the manual form and for the AI.
 * All fields required; optionals are `T | null` (strict mode requirement). Values, dates, installments
 * and interest arrive as TEXT and the core interprets them. No record-owner field.
 */
export const schemaInputEntry = z.strictObject({
  type: z.enum(ENTRY_TYPES),
  value_text: z.string(),
  description: z.string(),
  date_text: z.string().nullable(),
  method_id: z.string().nullable(),
  destination_id: z.string().nullable(),
  installments_text: z.string().nullable(),
  interest_text: z.string().nullable(),
  category: z.enum(Categories).nullable(),
  reverses_entry_id: z.string().nullable(),
  link_id: z.string().nullable(),
  counterparty_nickname: z.string().nullable(),
});
export type InputEntry = z.infer<typeof schemaInputEntry>;

/** Draft already interpreted by the core and saved in `proposals.data` (validated again at confirmation). */
export const schemaDataProposal = z.strictObject({
  type: z.enum(ENTRY_TYPES),
  value: z.number().int().positive().nullable(),
  valueTotal: z.number().int().positive().nullable(),
  description: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  methodId: z.string().nullable(),
  methodType: z.enum(['account', 'card']).nullable(),
  destinationId: z.string().nullable(),
  installments: z.number().int().min(1).max(120),
  interestPpm: z.number().int().min(0).nullable(),
  category: z.enum(Categories).nullable(),
  reversesId: z.string().nullable(),
  linkId: z.string().nullable(),
  linkType: z.enum(['invoice', 'debt', 'commitment', 'income', 'receivable']).nullable(),
  counterpartyNickname: z.string().nullable(),
  source: z.enum(['manual', 'chat', 'photo', 'pdf']),
  kind: z.enum(['entry', 'receivable']),
  /** Only on `receivable` proposals: id of the entry proposal it belongs to. */
  entryIdProposal: z.string().nullable(),
  /** Line extracted from a document: "PARC 03/10" text already read. */
  documentInstallment: z.object({ number: z.number().int(), total: z.number().int() }).nullable(),
});
export type DataProposal = z.infer<typeof schemaDataProposal>;
