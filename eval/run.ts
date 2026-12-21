import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClientAnthropic } from '../apps/web/src/server/adapters/ai/anthropic-client';
import { HELP, parseArguments } from './arguments';
import { executeEvaluation } from './executor';
import type { EvalCase, Group } from './executor';

/** Thin CLI: only wires arguments, files and the real client to `executeEvaluation` (the logic is tested in executor/evaluators). */
const root = dirname(fileURLToPath(import.meta.url));

function readCases(file: string, group: Group): EvalCase[] {
  return readFileSync(join(root, 'cases', file), 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => ({ ...(JSON.parse(l) as Omit<EvalCase, 'group'>), group }));
}

async function main(): Promise<number> {
  const read = parseArguments(process.argv.slice(2));
  if (!read.ok) {
    if (read.help) {
      process.stdout.write(`${HELP}\n`);
      return 0;
    }
    process.stderr.write(`${read.error ?? 'Invalid arguments.'}\n\n${HELP}\n`);
    return 2;
  }
  const { route, model, effort, limitUsd } = read.arguments;
  const key = process.env['ANTHROPIC_API_KEY'];
  if (!key) {
    process.stderr.write('ANTHROPIC_API_KEY is not set. Set the key in the environment and run again (nothing was spent).\n');
    return 3;
  }
  if (route === 'documents') {
    process.stderr.write('The documents evaluation depends on the extraction (T46) and arrives with it. Use --route text for now.\n');
    return 0;
  }

  const cases = [...readCases('text.jsonl', 'text'), ...readCases('questions.jsonl', 'questions'), ...readCases('injection.jsonl', 'injection')];
  const ai = createClientAnthropic({
    apiKey: key,
    // The runner does not log: the output is the results file.
    logger: { info: () => undefined, error: () => undefined },
    force: { model, effort },
  });
  const report = await executeEvaluation({ ai, nowMs: () => Date.now() }, cases, { route, model, effort, limitUsd });

  const folder = resolve(root, 'results');
  mkdirSync(folder, { recursive: true });
  const date = new Date().toISOString().slice(0, 10);
  const file = join(folder, `${date}-${route}-${model}-${effort}.json`);
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(
    `${report.summary.approved}/${report.executed} casos aprovados · p95 ${report.summary.p95Ms} ms · US$ ${(report.summary.costMicroUsd / 1_000_000).toFixed(4)}` +
      `${report.interruptedByLimit ? ' · INTERROMPIDO pelo limite' : ''}\nResultados em ${file}\n`,
  );
  return 0;
}

process.exitCode = await main();
