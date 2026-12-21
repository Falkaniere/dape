export type AiRoute = 'text' | 'attachment';

export type ToolDefinition = { name: string; description: string; input_schema: Record<string, unknown>; strict?: boolean };

export type AiInputBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; id: string; content: string; error: boolean }
  | { type: 'pdf'; base64: string }
  | { type: 'image'; base64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' };

export type AiMessage = { role: 'user' | 'assistant'; content: string | readonly AiInputBlock[] };

export type AiRequest = {
  route: AiRoute;
  system: string;
  tools: readonly ToolDefinition[];
  messages: readonly AiMessage[];
  maxTokens?: number;
  /** JSON Schema of the response (`output_config.format`): used in document extraction, always without tools. */
  structuredOutput?: Record<string, unknown>;
};

export type AiOutputBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown };

export type AiResponse = {
  blocks: readonly AiOutputBlock[];
  stopped: 'end' | 'tool_use' | 'limit';
  model: string;
  tokens: number;
  usage: { input: number; output: number; cacheWrite: number; cacheReading: number };
  costMicroUsd: number;
};

export type AiErrorCode = 'refusal' | 'timeout' | 'unavailable';

export class AiError extends Error {
  constructor(readonly code: AiErrorCode) {
    super(`ai_error:${code}`);
    this.name = 'ErroIa';
  }
}

/** Language model port. The AI only reads and explains: no user number is born here. */
export interface AiClient {
  converse(request: AiRequest): Promise<AiResponse>;
}
