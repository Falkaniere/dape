import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { splitPdf } from '@/server/ai/extraction/split-pdf';
import { PAGES_BY_RANGE, extractDocument } from '@/server/ai/extraction/extract-document';
import type { UsageAccumulated } from '@/server/ai/extraction/extract-document';
import { reconcileBatch, documentParseInstallment, linesForInputs } from '@/server/ai/extraction/lines-for-proposals';
import { schemaExtraction, extractionJsonSchema } from '@/server/ai/extraction/schema-extraction';
import type { Extraction } from '@/server/ai/extraction/schema-extraction';
import { ErrorAi } from '@/server/ports/client-ai';
import type { ClientAi, OrderAi, ResponseAi } from '@/server/ports/client-ai';

const line = (about: Partial<Extraction['lines'][number]> = {}): Extraction['lines'][number] => ({
  date_text: '20/02', description: 'Market', value_text: '84,90', nature: 'debit', installment_text: null, ...about,
});
const extraction = (about: Partial<Extraction> = {}): Extraction => ({
  type_document: 'invoice_card', issuer_text: 'Itaú', closing_text: '03/03', due_date_text: '10/03', total_text: '84,90', lines: [line()], notices: [], ...about,
});
const response = (text: string, stopped: ResponseAi['stopped'] = 'end'): ResponseAi => ({
  blocks: [{ type: 'text', text }], stopped, model: 'claude-sonnet-5-5', tokens: 10, usage: { input: 5, output: 5, cacheWrite: 0, cacheReading: 0 }, costMicroUsd: 100,
});
const newUsage = (): UsageAccumulated => ({ costMicroUsd: 0, input: 0, output: 0, cacheWrite: 0, cacheReading: 0, model: 'none' });

describe('extraction schema', () => {
  it('is strict, with nullable optionals, and the JSON Schema does not carry $schema', () => {
    expect(schemaExtraction.safeParse(extraction()).success).toBe(true);
    expect(schemaExtraction.safeParse({ ...extraction(), extra: 1 }).success).toBe(false);
    expect(schemaExtraction.safeParse(extraction({ type_document: 'slip' as never })).success).toBe(false);
    const js = extractionJsonSchema() as { additionalProperties: boolean; required: string[]; $schema?: string };
    expect(js.additionalProperties).toBe(false);
    expect(js.required).toContain('lines');
    expect(js.$schema).toBeUndefined();
  });
});

describe('documentParseInstallment', () => {
  it('reads "PARC 03/10" and "3 de 10"; refuses the incoherent', () => {
    expect(documentParseInstallment('PARC 03/10')).toEqual({ number: 3, total: 10 });
    expect(documentParseInstallment('3 de 10')).toEqual({ number: 3, total: 10 });
    expect(documentParseInstallment('11/10')).toBeNull();
    expect(documentParseInstallment('00/10')).toBeNull();
    expect(documentParseInstallment(null)).toBeNull();
  });
});

describe('linesForInputs', () => {
  it('each line becomes the common input, with the chosen method and the document\'s installment', () => {
    const [a, b] = linesForInputs(extraction({ lines: [line({ installment_text: 'PARC 03/10' }), line({ nature: 'credit', description: 'Reversal' })] }), 'cart');
    expect(a?.input).toMatchObject({ type: 'expense', value_text: '84,90', date_text: '20/02', method_id: 'cart', installments_text: null });
    expect(a?.documentInstallment).toEqual({ number: 3, total: 10 });
    expect(b?.input.type).toBe('reversal');
  });

  it('a credit on an account statement is income; an unknown nature continues as an expense for review', () => {
    const [c, d] = linesForInputs(extraction({ type_document: 'statement_account', lines: [line({ nature: 'credit' }), line({ nature: 'unknown' })] }), null);
    expect(c?.input.type).toBe('revenue');
    expect(d?.input.type).toBe('expense');
    expect(c?.input.method_id).toBeNull();
  });
});

describe('reconcileBatch', () => {
  it('equal sum to the total → reconciled', () => {
    expect(reconcileBatch(extraction())).toEqual({ type: 'reconciled', total: 'R$ 84,90' });
  });

  it('different sum → notice with the exact difference, computed by the code', () => {
    const r = reconcileBatch(extraction({ total_text: '200,00', lines: [line({ value_text: '84,90' }), line({ value_text: '100,00' })] }));
    expect(r).toMatchObject({ type: 'difference', total: 'R$ 200,00', sum: 'R$ 184,90', difference: 'R$ 15,10' });
    expect((r as { notice: string }).notice).toContain('R$ 15,10');
  });

  it('a credit subtracts; the surplus shows up as a negative difference', () => {
    const r = reconcileBatch(extraction({ total_text: '50,00', lines: [line({ value_text: '100,00' }), line({ value_text: '30,00', nature: 'credit' })] }));
    expect(r).toMatchObject({ type: 'difference', sum: 'R$ 70,00', difference: '-R$ 20,00' });
  });

  it('a line without a readable value prevents "reconciled" even if the rest adds up', () => {
    const r = reconcileBatch(extraction({ lines: [line(), line({ value_text: 'uns 80' })] }));
    expect(r.type).toBe('difference');
    expect((r as { notice: string }).notice).toContain('1 linha(s) sem valor legível');
  });

  it('without a total (or an unreadable total) → no_total', () => {
    expect(reconcileBatch(extraction({ total_text: null }))).toEqual({ type: 'without_total' });
    expect(reconcileBatch(extraction({ total_text: 'muito' }))).toEqual({ type: 'without_total' });
  });
});

describe('extractDocument', () => {
  const pdfOf = async (pages: number): Promise<Uint8Array> => {
    const d = await PDFDocument.create();
    for (let i = 0; i < pages; i++) d.addPage([200, 200]);
    return d.save();
  };
  const aiFalse = (steps: Array<ResponseAi | Error>): { ai: ClientAi; requests: OrderAi[] } => {
    const requests: OrderAi[] = [];
    let i = 0;
    return {
      requests,
      ai: { chat: async (p) => { requests.push(p); const x = steps[i++] as ResponseAi | Error; if (x instanceof Error) throw x; return x; } },
    };
  };

  it('calls without tools, with structured output and the document as a data block; sums the usage', async () => {
    const { ai, requests } = aiFalse([response(JSON.stringify(extraction()))]);
    const usage = newUsage();
    const r = await extractDocument(ai, { bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg' }, usage);
    expect(r.lines).toHaveLength(1);
    expect(requests[0]?.tools).toEqual([]);
    expect(requests[0]?.outputStructured).toBeDefined();
    expect(requests[0]?.route).toBe('attachment');
    expect((requests[0]?.messages[0]?.content as unknown as { type: string }[])[0]?.type).toBe('image');
    expect(requests[0]?.system).toMatch(/dado, não ordem/);
    expect(usage).toMatchObject({ costMicroUsd: 100, input: 5, output: 5, model: 'claude-sonnet-5-5' });
  });

  it('max_tokens → reprocesses the PDF in page ranges and joins the lines', async () => {
    const bytes = await pdfOf(PAGES_BY_RANGE * 2 + 1); // 3 faixas
    const { ai, requests } = aiFalse([
      response('{', 'limit'),
      response(JSON.stringify(extraction({ total_text: '300,00', lines: [line({ description: 'A' })] }))),
      response(JSON.stringify(extraction({ total_text: null, lines: [line({ description: 'B' })] }))),
      response(JSON.stringify(extraction({ total_text: null, lines: [line({ description: 'C' })], notices: ['blurred'] }))),
    ]);
    const usage = newUsage();
    const r = await extractDocument(ai, { bytes, mime: 'application/pdf' }, usage);
    expect(r.lines.map((l) => l.description)).toEqual(['A', 'B', 'C']);
    expect(r.total_text).toBe('300,00');
    expect(r.notices).toEqual(['blurred', 'Documento lido em 3 faixas de páginas.']);
    expect(requests).toHaveLength(4);
    expect(usage.costMicroUsd).toBe(400);
  });

  it('max_tokens on an image (or a short PDF) cannot be split: error', async () => {
    await expect(extractDocument(aiFalse([response('{', 'limit')]).ai, { bytes: new Uint8Array([1]), mime: 'image/png' }, newUsage())).rejects.toBeInstanceOf(ErrorAi);
    await expect(extractDocument(aiFalse([response('{', 'limit')]).ai, { bytes: await pdfOf(2), mime: 'application/pdf' }, newUsage())).rejects.toBeInstanceOf(ErrorAi);
  });

  it('invalid JSON or outside the schema → error; a refusal goes up as a refusal', async () => {
    await expect(extractDocument(aiFalse([response('não é json')]).ai, { bytes: new Uint8Array([1]), mime: 'image/png' }, newUsage())).rejects.toMatchObject({ code: 'unavailable' });
    await expect(extractDocument(aiFalse([response('{"linhas": 1}')]).ai, { bytes: new Uint8Array([1]), mime: 'image/png' }, newUsage())).rejects.toMatchObject({ code: 'unavailable' });
    await expect(extractDocument(aiFalse([new ErrorAi('refusal')]).ai, { bytes: new Uint8Array([1]), mime: 'image/png' }, newUsage())).rejects.toMatchObject({ code: 'refusal' });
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
