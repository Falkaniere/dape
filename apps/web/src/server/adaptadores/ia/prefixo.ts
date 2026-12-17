import type { DefinicaoTool } from '../../portas/cliente-ia';

function ordenar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(ordenar);
  if (valor !== null && typeof valor === 'object') {
    const origem = valor as Record<string, unknown>;
    return Object.fromEntries(Object.keys(origem).sort().map((k) => [k, ordenar(origem[k])]));
  }
  return valor;
}

/** Prefixo cacheável (tools + system) com chaves e tools em ordem canônica: bytes idênticos para qualquer usuário. */
export function serializarPrefixo(system: string, tools: readonly DefinicaoTool[]): string {
  const ordenadas = [...tools].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return JSON.stringify({ tools: ordenar(ordenadas), system });
}

export function ferramentasOrdenadas(tools: readonly DefinicaoTool[]): DefinicaoTool[] {
  return (JSON.parse(serializarPrefixo('', tools)) as { tools: DefinicaoTool[] }).tools;
}
