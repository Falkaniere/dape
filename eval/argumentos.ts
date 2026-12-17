export type RotaDeAvaliacao = 'texto' | 'documentos';
export const MODELOS = ['claude-haiku-5-5', 'claude-sonnet-5-5'] as const;
export const ESFORCOS = ['low', 'medium', 'high'] as const;

export interface Argumentos {
  rota: RotaDeAvaliacao;
  modelo: (typeof MODELOS)[number];
  effort: (typeof ESFORCOS)[number];
  limiteUsd: number;
}

export const AJUDA = `Uso: pnpm eval --rota texto|documentos --limite-usd <valor> [--modelo <id>] [--effort <nivel>]

Roda o conjunto de casos de avaliação (spec §5) contra a API e grava
eval/resultados/<data>-<rota>-<modelo>-<effort>.json, só com resultados (sem o conteúdo dos casos).

Opções:
  --rota        texto (lançamentos, perguntas e injeção) ou documentos
  --limite-usd  OBRIGATÓRIO. Teto de gasto em US$; a execução para ao atingi-lo
  --modelo      ${MODELOS.join(' | ')} (padrão: claude-haiku-5-5)
  --effort      ${ESFORCOS.join(' | ')} (padrão: low no texto, medium em documentos)
  --help        mostra esta ajuda

Precisa de ANTHROPIC_API_KEY no ambiente. Gasta dinheiro de verdade: rode só com o ok do autor.
Documentos reais só são lidos de golden-reais/eval/ (fora do git).`;

export type ResultadoDosArgumentos = { ok: true; argumentos: Argumentos } | { ok: false; ajuda: boolean; erro?: string };

function valorDe(argv: readonly string[], nome: string): string | undefined {
  const i = argv.indexOf(nome);
  return i >= 0 ? argv[i + 1] : undefined;
}

export function lerArgumentos(argv: readonly string[]): ResultadoDosArgumentos {
  if (argv.includes('--help') || argv.includes('-h')) return { ok: false, ajuda: true };
  const rota = valorDe(argv, '--rota');
  if (rota !== 'texto' && rota !== 'documentos') return { ok: false, ajuda: false, erro: '--rota deve ser texto ou documentos.' };
  const limite = valorDe(argv, '--limite-usd');
  const limiteUsd = limite === undefined ? NaN : Number(limite.replace(',', '.'));
  if (!Number.isFinite(limiteUsd) || limiteUsd <= 0) return { ok: false, ajuda: false, erro: '--limite-usd é obrigatório e deve ser maior que zero (ex.: --limite-usd 5).' };
  const modelo = valorDe(argv, '--modelo') ?? 'claude-haiku-5-5';
  if (!(MODELOS as readonly string[]).includes(modelo)) return { ok: false, ajuda: false, erro: `--modelo deve ser um de: ${MODELOS.join(', ')}.` };
  const effort = valorDe(argv, '--effort') ?? (rota === 'texto' ? 'low' : 'medium');
  if (!(ESFORCOS as readonly string[]).includes(effort)) return { ok: false, ajuda: false, erro: `--effort deve ser um de: ${ESFORCOS.join(', ')}.` };
  return { ok: true, argumentos: { rota, modelo: modelo as Argumentos['modelo'], effort: effort as Argumentos['effort'], limiteUsd } };
}
