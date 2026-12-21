export type EvaluationRoute = 'text' | 'documents';
export const Models = ['claude-haiku-5-5', 'claude-sonnet-5-5'] as const;
export const Efforts = ['low', 'medium', 'high'] as const;

export interface Arguments {
  route: EvaluationRoute;
  model: (typeof Models)[number];
  effort: (typeof Efforts)[number];
  limitUsd: number;
}

export const Help = `Usage: pnpm eval --route text|documents --limit-usd <value> [--model <id>] [--effort <level>]

Runs the evaluation case set (spec §5) against the API and writes
eval/results/<date>-<route>-<model>-<effort>.json, with results only (no case content).

Options:
  --route       text (entries, questions and injection) or documents
  --limit-usd   REQUIRED. Spending cap in US$; the run stops when it is reached
  --model       ${Models.join(' | ')} (default: claude-haiku-5-5)
  --effort      ${Efforts.join(' | ')} (default: low for text, medium for documents)
  --help        shows this help

Needs ANTHROPIC_API_KEY in the environment. It spends real money: run only with the author's OK.
Real documents are only read from golden-real/eval/ (outside git).'`;

export type ArgumentsResult = { ok: true; arguments: Arguments } | { ok: false; help: boolean; error?: string };

function valueOf(argv: readonly string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}

export function parseArguments(argv: readonly string[]): ArgumentsResult {
  if (argv.includes('--help') || argv.includes('-h')) return { ok: false, help: true };
  const route = valueOf(argv, '--route');
  if (route !== 'text' && route !== 'documents') return { ok: false, help: false, error: '--route must be text or documents.' };
  const limit = valueOf(argv, '--limit-usd');
  const limitUsd = limit === undefined ? NaN : Number(limit.replace(',', '.'));
  if (!Number.isFinite(limitUsd) || limitUsd <= 0) return { ok: false, help: false, error: '--limit-usd is required and must be greater than zero (e.g. --limit-usd 5).' };
  const model = valueOf(argv, '--model') ?? 'claude-haiku-5-5';
  if (!(Models as readonly string[]).includes(model)) return { ok: false, help: false, error: `--model must be one of: ${Models.join(', ')}.` };
  const effort = valueOf(argv, '--effort') ?? (route === 'text' ? 'low' : 'medium');
  if (!(Efforts as readonly string[]).includes(effort)) return { ok: false, help: false, error: `--effort must be one of: ${Efforts.join(', ')}.` };
  return { ok: true, arguments: { route, model: model as Arguments['model'], effort: effort as Arguments['effort'], limitUsd } };
}
