import { z } from 'zod';
import { CATEGORIES } from '../../validation/transaction-input';

export const DOCUMENT_TYPES = ['card_statement', 'account_bank_statement', 'receipt', 'invoice', 'other'] as const;

/** Extraction output (spec §5): everything is text copied from the document; the app interprets it with the core. Optionals are `T | null`. */
export const extractionSchema = z.strictObject({
  document_type: z.enum(DOCUMENT_TYPES),
  issuer_text: z.string().nullable(),
  closing_text: z.string().nullable(),
  due_date_text: z.string().nullable(),
  total_text: z.string().nullable(),
  lines: z.array(
    z.strictObject({
      date_text: z.string(),
      description: z.string(),
      amount_text: z.string(),
      direction: z.enum(['debit', 'credit', 'unknown']),
      kind: z.enum(['charge', 'refund', 'payment', 'previous_balance']),
      installment_text: z.string().nullable(),
      /** A suggestion the user checks, never a number. */
      category: z.enum(CATEGORIES).nullable(),
    }),
  ),
  warnings: z.array(z.string()),
});
export type Extraction = z.infer<typeof extractionSchema>;
export type ExtractedLine = Extraction['lines'][number];

export function extractionJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(extractionSchema, { io: 'input' }) as Record<string, unknown>;
  delete schema['$schema'];
  return schema;
}
