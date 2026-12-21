import { z } from 'zod';

export const DOCUMENT_TYPES = ['invoice_card', 'statement_account', 'receipt', 'note_fiscal', 'other'] as const;

/** Extraction output (spec §5): all text copied from the document; the app interprets it with the core. Optionals are `T | null`. */
export const schemaExtraction = z.strictObject({
  type_document: z.enum(DOCUMENT_TYPES),
  issuer_text: z.string().nullable(),
  closing_text: z.string().nullable(),
  due_date_text: z.string().nullable(),
  total_text: z.string().nullable(),
  lines: z.array(
    z.strictObject({
      date_text: z.string(),
      description: z.string(),
      value_text: z.string(),
      nature: z.enum(['debit', 'credit', 'unknown']),
      installment_text: z.string().nullable(),
    }),
  ),
  notices: z.array(z.string()),
});
export type Extraction = z.infer<typeof schemaExtraction>;
export type LineExtracted = Extraction['lines'][number];

export function extractionJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(schemaExtraction, { io: 'input' }) as Record<string, unknown>;
  delete schema['$schema'];
  return schema;
}
