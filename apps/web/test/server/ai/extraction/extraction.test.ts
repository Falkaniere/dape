import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { splitPdf } from '@/server/ai/extraction/split-pdf';
import { PAGES_BY_RANGE, extractDocument } from '@/server/ai/extraction/extract-document';
import type { AccumulatedUsage } from '@/server/ai/extraction/extract-document';
import { documentTotals, parseDocumentInstallment, linesToInputs, leftOutWarnings } from '@/server/ai/extraction/lines-for-proposals';
import { extractionSchema, extractionJsonSchema } from '@/server/ai/extraction/extraction-schema';
import type { Extraction } from '@/server/ai/extraction/extraction-schema';
import { AiError } from '@/server/ports/ai-client';
import type { AiClient, AiRequest, AiResponse } from '@/server/ports/ai-client';

const line = (over: Partial<Extraction['lines'][number]> = {}): Extraction['lines'][number] => ({
  date_text: '20/02', description: 'MERCADO', amount_text: '84,90', direction: 'debit', kind: 'charge', installment_text: null, category: null, ...over,
});
const extraction = (over: Partial<Extraction> = {}): Extraction => ({
  document_type: 'card_statement', issuer_text: 'Itaú', closing_text: '03/03', due_date_text: '10/03', total_text: '84,90', lines: [line()], warnings: [], ...over,
});
const response = (text: string, stopped: AiResponse['stopped'] = 'end'): AiResponse => ({
  blocks: [{ type: 'text', text }], stopped, model: 'claude-sonnet-5-5', tokens: 10, usage: { input: 5, output: 5, cacheWrite: 0, cacheReading: 0 }, costMicroUsd: 100,
});
const newUsage = (): AccumulatedUsage => ({ costMicroUsd: 0, input: 0, output: 0, cacheWrite: 0, cacheReading: 0, model: 'none' });

describe('extraction schema', () => {
  it('is strict, with nullable optionals, and the JSON Schema does not carry $schema', () => {
    expect(extractionSchema.safeParse(extraction()).success).toBe(true);
    expect(extractionSchema.safeParse({ ...extraction(), extra: 1 }).success).toBe(false);
    expect(extractionSchema.safeParse(extraction({ document_type: 'recibo' as never })).success).toBe(false);
    const js = extractionJsonSchema() as { additionalProperties: boolean; required: string[]; $schema?: string };
    expect(js.additionalProperties).toBe(false);
    expect(js.required).toContain('lines');
    expect(js.$schema).toBeUndefined();
  });
});

describe('parseDocumentInstallment', () => {
  it('reads "PARC 03/10" and "3 de 10"; refuses the incoherent', () => {
    expect(parseDocumentInstallment('PARC 03/10')).toEqual({ number: 3, total: 10 });
    expect(parseDocumentInstallment('3 de 10')).toEqual({ number: 3, total: 10 });
    expect(parseDocumentInstallment('11/10')).toBeNull();
    expect(parseDocumentInstallment('00/10')).toBeNull();
    expect(parseDocumentInstallment(null)).toBeNull();
  });
});

describe('linesToInputs', () => {
  it('each line becomes the common input, with the chosen payment method and the document\'s installment', () => {
    const [a, b] = linesToInputs(extraction({ lines: [line({ installment_text: 'PARC 03/10' }), line({ direction: 'credit', description: 'ESTORNO' })] }), 'cart');
    expect(a?.input).toMatchObject({ type: 'expense', amount_text: '84,90', date_text: '20/02', payment_method_id: 'cart', installments_text: null });
    expect(a?.documentInstallment).toEqual({ number: 3, total: 10 });
    expect(b?.input.type).toBe('reversal');
  });

  it('keeps the suggested category of a purchase, never of a credit', () => {
    const lines = [line({ category: 'mercado' }), line({ category: 'mercado', direction: 'credit' }), line()];
    expect(linesToInputs(extraction({ lines }), 'cart').map((l) => l.input.category)).toEqual(['mercado', null, null]);
  });

  it('a credit on an account statement is income; an unknown direction goes on as an expense for review', () => {
    const [c, d] = linesToInputs(extraction({ document_type: 'account_bank_statement', lines: [line({ direction: 'credit' }), line({ direction: 'unknown' })] }), null);
    expect(c?.input.type).toBe('income');
    expect(d?.input.type).toBe('expense');
    expect(c?.input.payment_method_id).toBeNull();
  });
});

describe('documentTotals', () => {
  it('reads the total of the document in cents', () => {
    expect(documentTotals(extraction({ total_text: 'R$ 4.385,20' }))).toEqual({ documentTotal: 438520, carried: 0 });
  });

  it('without a total, or with one that cannot be read, there is none', () => {
    expect(documentTotals(extraction({ total_text: null })).documentTotal).toBeNull();
    expect(documentTotals(extraction({ total_text: 'muito' })).documentTotal).toBeNull();
  });

  it('the final balance of a bank statement is not the sum of its lines', () => {
    expect(documentTotals(extraction({ document_type: 'account_bank_statement', total_text: '1.000,00' })).documentTotal).toBeNull();
  });

  it('carries the previous balance minus what was paid', () => {
    const lines = [line({ amount_text: '900,00', kind: 'previous_balance' }), line({ amount_text: '-600,00', direction: 'credit', kind: 'payment' }), line()];
    expect(documentTotals(extraction({ lines })).carried).toBe(30000);
  });

  it('money received is not a charge: a receipt has no total to check against', () => {
    expect(documentTotals(extraction({ document_type: 'receipt', total_text: '500,00', lines: [line({ direction: 'credit' })] })).documentTotal).toBeNull();
    expect(documentTotals(extraction({ document_type: 'receipt', total_text: '500,00', lines: [line()] })).documentTotal).toBe(50000);
  });

  it.each([{ amount_text: '-50,00' }, { amount_text: '50,00', direction: 'credit' as const }])('a credit left by the previous statement is carried as negative (%o)', (over) => {
    expect(documentTotals(extraction({ lines: [line({ kind: 'previous_balance', ...over }), line()] })).carried).toBe(-5000);
  });

  it('a payment whose previous balance is not printed is not part of this total', () => {
    expect(documentTotals(extraction({ lines: [line({ amount_text: '600,00', direction: 'credit', kind: 'payment' }), line()] })).carried).toBe(0);
  });
});

describe('extractDocument', () => {
  const pdfOf = async (pages: number): Promise<Uint8Array> => {
    const d = await PDFDocument.create();
    for (let i = 0; i < pages; i++) d.addPage([200, 200]);
    return d.save();
  };
  const fakeAi = (steps: Array<AiResponse | Error>): { ai: AiClient; requests: AiRequest[] } => {
    const requests: AiRequest[] = [];
    let i = 0;
    return {
      requests,
      ai: { converse: async (p) => { requests.push(p); const x = steps[i++] as AiResponse | Error; if (x instanceof Error) throw x; return x; } },
    };
  };

  it('calls without tools, with structured output and the document as a data block; adds up the usage', async () => {
    const { ai, requests } = fakeAi([response(JSON.stringify(extraction()))]);
    const usage = newUsage();
    const r = await extractDocument(ai, { bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg' }, usage);
    expect(r.lines).toHaveLength(1);
    expect(requests[0]?.tools).toEqual([]);
    expect(requests[0]?.structuredOutput).toBeDefined();
    expect(requests[0]?.route).toBe('attachment');
    expect((requests[0]?.messages[0]?.content as unknown as { type: string }[])[0]?.type).toBe('image');
    expect(requests[0]?.system).toMatch(/data, not orders/);
    expect(usage).toMatchObject({ costMicroUsd: 100, input: 5, output: 5, model: 'claude-sonnet-5-5' });
  });

  it('max_tokens → reprocesses the PDF by page ranges and joins the lines', async () => {
    const bytes = await pdfOf(PAGES_BY_RANGE * 2 + 1); // 3 faixas
    const { ai, requests } = fakeAi([
      response('{', 'limit'),
      response(JSON.stringify(extraction({ total_text: '300,00', lines: [line({ description: 'A' })] }))),
      response(JSON.stringify(extraction({ total_text: null, lines: [line({ description: 'B' })] }))),
      response(JSON.stringify(extraction({ total_text: null, lines: [line({ description: 'C' })], warnings: ['borrado'] }))),
    ]);
    const usage = newUsage();
    const r = await extractDocument(ai, { bytes, mime: 'application/pdf' }, usage);
    expect(r.lines.map((l) => l.description)).toEqual(['A', 'B', 'C']);
    expect(r.total_text).toBe('300,00');
    expect(r.warnings).toEqual(['borrado', 'Documento lido em 3 faixas de páginas.']);
    expect(requests).toHaveLength(4);
    expect(usage.costMicroUsd).toBe(400);
  });

  it('max_tokens on an image (or short PDF) cannot be split: error', async () => {
    await expect(extractDocument(fakeAi([response('{', 'limit')]).ai, { bytes: new Uint8Array([1]), mime: 'image/png' }, newUsage())).rejects.toBeInstanceOf(AiError);
    await expect(extractDocument(fakeAi([response('{', 'limit')]).ai, { bytes: await pdfOf(2), mime: 'application/pdf' }, newUsage())).rejects.toBeInstanceOf(AiError);
  });

  it('invalid JSON or outside the schema → error; a refusal surfaces as a refusal', async () => {
    await expect(extractDocument(fakeAi([response('não é json')]).ai, { bytes: new Uint8Array([1]), mime: 'image/png' }, newUsage())).rejects.toMatchObject({ code: 'unavailable' });
    await expect(extractDocument(fakeAi([response('{"linhas": 1}')]).ai, { bytes: new Uint8Array([1]), mime: 'image/png' }, newUsage())).rejects.toMatchObject({ code: 'unavailable' });
    await expect(extractDocument(fakeAi([new AiError('refusal')]).ai, { bytes: new Uint8Array([1]), mime: 'image/png' }, newUsage())).rejects.toMatchObject({ code: 'refusal' });
  });
});

describe('splitPdf', () => {
  it('splits into ranges and preserves the total page count', async () => {
    const d = await PDFDocument.create();
    for (let i = 0; i < 9; i++) d.addPage([100, 100]);
    const ranges = await splitPdf(await d.save(), 4);
    expect(ranges).toHaveLength(3);
    const counts = await Promise.all(ranges.map(async (f) => (await PDFDocument.load(f)).getPageCount()));
    expect(counts).toEqual([4, 4, 1]);
  });
});

describe('card statement lines that are not spending', () => {
  const statementLines = [
    line({ description: 'SALDO ANTERIOR', amount_text: '900,00', kind: 'previous_balance' }),
    line({ description: 'PAGAMENTO', amount_text: '900,00', direction: 'credit', kind: 'payment' }),
    line({ description: 'LOJA', amount_text: '50,00' }),
  ];

  it('drops payments and the previous balance', () => {
    expect(linesToInputs(extraction({ lines: statementLines }), null).map((l) => l.input.description)).toEqual(['LOJA']);
  });

  it('keeps them on an account statement', () => {
    expect(linesToInputs(extraction({ document_type: 'account_bank_statement', lines: statementLines }), null)).toHaveLength(3);
  });

  it('says nothing when the previous balance was paid in full', () => {
    expect(leftOutWarnings(extraction({ lines: statementLines }))).toEqual([]);
  });

  it('reads payments and refunds printed with a minus sign', () => {
    const warnings = leftOutWarnings(extraction({ lines: [
      line({ amount_text: '1.000,00', kind: 'previous_balance' }), line({ amount_text: '-1.000,00', direction: 'credit', kind: 'payment' }),
      line({ amount_text: '- R$ 50,00', direction: 'credit', kind: 'refund' }),
    ] }));
    expect(warnings).toEqual([expect.stringContaining('50,00')]);
  });

  it('warns about an unpaid previous balance and about refunds left out', () => {
    const warnings = leftOutWarnings(extraction({ lines: [
      line({ amount_text: '900,00', kind: 'previous_balance' }), line({ amount_text: '600,00', direction: 'credit', kind: 'payment' }),
      line({ amount_text: '30,00', direction: 'credit', kind: 'refund' }),
    ] }));
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain('300,00');
    expect(warnings[1]).toContain('30,00');
  });
});
