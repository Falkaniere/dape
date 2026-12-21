import type { DefinitionTool } from '../../ports/client-ai';

function sort(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sort);
  if (value !== null && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(source).sort().map((k) => [k, sort(source[k])]));
  }
  return value;
}

/** Cacheable prefix (tools + system) with keys and tools in canonical order: identical bytes for any user. */
export function serializePrefix(system: string, tools: readonly DefinitionTool[]): string {
  const sorted = [...tools].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return JSON.stringify({ tools: sort(sorted), system });
}

export function toolsSorted(tools: readonly DefinitionTool[]): DefinitionTool[] {
  return (JSON.parse(serializePrefix('', tools)) as { tools: DefinitionTool[] }).tools;
}
