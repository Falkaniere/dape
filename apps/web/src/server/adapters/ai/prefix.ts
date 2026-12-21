import type { ToolDefinition } from '../../ports/ai-client';

function sort(amount: unknown): unknown {
  if (Array.isArray(amount)) return amount.map(sort);
  if (amount !== null && typeof amount === 'object') {
    const source = amount as Record<string, unknown>;
    return Object.fromEntries(Object.keys(source).sort().map((k) => [k, sort(source[k])]));
  }
  return amount;
}

/** Cacheable prefix (tools + system) with keys and tools in canonical order: identical bytes for every user. */
export function serializePrefix(system: string, tools: readonly ToolDefinition[]): string {
  const sorted = [...tools].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return JSON.stringify({ tools: sort(sorted), system });
}

export function sortedTools(tools: readonly ToolDefinition[]): ToolDefinition[] {
  return (JSON.parse(serializePrefix('', tools)) as { tools: ToolDefinition[] }).tools;
}
