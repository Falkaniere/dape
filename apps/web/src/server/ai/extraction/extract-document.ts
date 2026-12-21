import { AiError } from '../../ports/ai-client';
import type { AiInputBlock, AiClient, AiResponse } from '../../ports/ai-client';
import { splitPdf } from './split-pdf';
import { EXTRACTION_REQUEST, PROMPT_EXTRACTION } from './extraction-prompt';
import { extractionSchema, extractionJsonSchema } from './extraction-schema';
import type { Extraction } from './extraction-schema';

export const PAGES_BY_RANGE = 4;

export interface AccumulatedUsage {
  costMicroUsd: number;
  input: number;
  output: number;
  cacheWrite: number;
  cacheReading: number;
  model: string;
}

export interface FileToExtract {
  bytes: Uint8Array;
  mime: string;
}

function base64Of(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function fileBlock(a: FileToExtract): AiInputBlock {
  if (a.mime === 'application/pdf') return { type: 'pdf', base64: base64Of(a.bytes) };
  return { type: 'image', base64: base64Of(a.bytes), mediaType: a.mime as 'image/jpeg' | 'image/png' | 'image/webp' };
}

function add(usage: AccumulatedUsage, r: AiResponse): void {
  usage.costMicroUsd += r.costMicroUsd;
  usage.input += r.usage.input;
  usage.output += r.usage.output;
  usage.cacheWrite += r.usage.cacheWrite;
  usage.cacheReading += r.usage.cacheReading;
  usage.model = r.model;
}

/** One call, no tools, structured output. `limit` (max_tokens) is signaled to the caller, which reprocesses by ranges. */
async function extractOne(ai: AiClient, file: FileToExtract, usage: AccumulatedUsage): Promise<Extraction | 'limit'> {
  const r = await ai.converse({
    route: 'attachment',
    system: PROMPT_EXTRACTION,
    tools: [],
    messages: [{ role: 'user', content: [fileBlock(file), { type: 'text', text: EXTRACTION_REQUEST }] }],
    structuredOutput: extractionJsonSchema(),
    maxTokens: 16_000,
  });
  add(usage, r);
  if (r.stopped === 'limit') return 'limit';
  const text = r.blocks.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new AiError('unavailable');
  }
  const read = extractionSchema.safeParse(json);
  if (!read.success) throw new AiError('unavailable');
  return read.data;
}

/**
 * Extracts the document. If the response exceeds `max_tokens`, reprocesses the PDF by page ranges and joins the lines
 * (the total and the due dates come from the first range that brings them). Refusals and errors surface as `AiError`.
 */
export async function extractDocument(ai: AiClient, file: FileToExtract, usage: AccumulatedUsage): Promise<Extraction> {
  const whole = await extractOne(ai, file, usage);
  if (whole !== 'limit') return whole;
  if (file.mime !== 'application/pdf') throw new AiError('unavailable');

  const ranges = await splitPdf(file.bytes, PAGES_BY_RANGE);
  if (ranges.length < 2) throw new AiError('unavailable');
  const parts: Extraction[] = [];
  for (const bytes of ranges) {
    const part = await extractOne(ai, { bytes, mime: 'application/pdf' }, usage);
    if (part === 'limit') throw new AiError('unavailable');
    parts.push(part);
  }
  const first = (field: 'issuer_text' | 'closing_text' | 'due_date_text' | 'total_text'): string | null => parts.map((p) => p[field]).find((v) => v !== null) ?? null;
  return {
    document_type: parts[0]?.document_type ?? 'other',
    issuer_text: first('issuer_text'),
    closing_text: first('closing_text'),
    due_date_text: first('due_date_text'),
    total_text: first('total_text'),
    lines: parts.flatMap((p) => p.lines),
    warnings: [...parts.flatMap((p) => p.warnings), `Documento lido em ${ranges.length} faixas de páginas.`],
  };
}
