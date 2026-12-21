export type RouteAi = 'text' | 'attachment';

export type DefinitionTool = { name: string; description: string; input_schema: Record<string, unknown>; strict?: boolean };

export type BlockInputAi =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; id: string; content: string; error: boolean }
  | { type: 'pdf'; base64: string }
  | { type: 'image'; base64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' };

export type MessageAi = { role: 'user' | 'assistant'; content: string | readonly BlockInputAi[] };

export type OrderAi = {
  route: RouteAi;
  system: string;
  tools: readonly DefinitionTool[];
  messages: readonly MessageAi[];
  maxTokens?: number;
  /** Response JSON Schema (`output_config.format`): used in document extraction, always without tools. */
  outputStructured?: Record<string, unknown>;
};

export type BlockOutputAi =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown };

export type ResponseAi = {
  blocks: readonly BlockOutputAi[];
  stopped: 'end' | 'tool_use' | 'limit';
  model: string;
  tokens: number;
  usage: { input: number; output: number; cacheWrite: number; cacheReading: number };
  costMicroUsd: number;
};

export type CodeErrorAi = 'refusal' | 'time_exhausted' | 'unavailable';

export class ErrorAi extends Error {
  constructor(readonly code: CodeErrorAi) {
    super(`error_ai:${code}`);
    this.name = 'ErrorAi';
  }
}

/** Language model port. The AI only reads and explains: no user number is born here. */
export interface ClientAi {
  chat(order: OrderAi): Promise<ResponseAi>;
}
