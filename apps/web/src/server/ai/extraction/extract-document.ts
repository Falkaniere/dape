import { ErrorAi } from '../../ports/client-ai';
import type { BlockInputAi, ClientAi, ResponseAi } from '../../ports/client-ai';
import { splitPdf } from './split-pdf';
import { EXTRACTION_ORDER, PROMPT_EXTRACTION } from './prompt-extraction';
import { schemaExtraction, extractionJsonSchema } from './schema-extraction';
import type { Extraction } from './schema-extraction';

export const PAGES_BY_RANGE = 4;

export interface UsageAccumulated {
  costMicroUsd: number;
  input: number;
  output: number;
  cacheWrite: number;
  cacheReading: number;
  model: string;
}

export interface FileForExtract {
  bytes: Uint8Array;
  mime: string;
}

function base64Of(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function fileBlock(a: FileForExtract): BlockInputAi {
  if (a.mime === 'application/pdf') return { type: 'pdf', base64: base64Of(a.bytes) };
  return { type: 'image', base64: base64Of(a.bytes), mediaType: a.mime as 'image/jpeg' | 'image/png' | 'image/webp' };
}

function add(usage: UsageAccumulated, r: ResponseAi): void {
  usage.costMicroUsd += r.costMicroUsd;
  usage.input += r.usage.input;
  usage.output += r.usage.output;
  usage.cacheWrite += r.usage.cacheWrite;
  usage.cacheReading += r.usage.cacheReading;
  usage.model = r.model;
}

/** One call, no tools, with structured output. `limit` (max_tokens) is signaled to the caller, which reprocesses in ranges. */
async function extractA(ai: ClientAi, file: FileForExtract, usage: UsageAccumulated): Promise<Extraction | 'limit'> {
  const r = await ai.chat({
    route: 'attachment',
    system: PROMPT_EXTRACTION,
    tools: [],
    messages: [{ role: 'user', content: [fileBlock(file), { type: 'text', text: EXTRACTION_ORDER }] }],
    outputStructured: extractionJsonSchema(),
    maxTokens: 16_000,
  });
  add(usage, r);
  if (r.stopped === 'limit') return 'limit';
  const text = r.blocks.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ErrorAi('unavailable');
  }
  const read = schemaExtraction.safeParse(json);
  if (!read.success) throw new ErrorAi('unavailable');
  return read.data;
}

/**
 * Extracts the document. If the response overflows `max_tokens`, reprocesses the PDF in page ranges and joins the lines
 * (the total and due dates come from the first range that brings them). Refusals and errors go up as `ErrorAi`.
 */
export async function extractDocument(ai: ClientAi, file: FileForExtract, usage: UsageAccumulated): Promise<Extraction> {
  const whole = await extractA(ai, file, usage);
  if (whole !== 'limit') return whole;
  if (file.mime !== 'application/pdf') throw new ErrorAi('unavailable');

  const ranges = await splitPdf(file.bytes, PAGES_BY_RANGE);
  if (ranges.length < 2) throw new ErrorAi('unavailable');
  const parts: Extraction[] = [];
  for (const bytes of ranges) {
    const part = await extractA(ai, { bytes, mime: 'application/pdf' }, usage);
    if (part === 'limit') throw new ErrorAi('unavailable');
    parts.push(part);
  }
  const first = (field: 'issuer_text' | 'closing_text' | 'due_date_text' | 'total_text'): string | null => parts.map((p) => p[field]).find((v) => v !== null) ?? null;
  return {
    type_document: parts[0]?.type_document ?? 'other',
    issuer_text: first('issuer_text'),
    closing_text: first('closing_text'),
    due_date_text: first('due_date_text'),
    total_text: first('total_text'),
    lines: parts.flatMap((p) => p.lines),
    notices: [...parts.flatMap((p) => p.notices), `Documento lido em ${ranges.length} faixas de páginas.`],
  };
}
