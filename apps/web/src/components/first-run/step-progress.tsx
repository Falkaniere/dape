import { FIRST_RUN_STEPS } from '@/server/use-cases/first-run/steps';
import type { FirstRunStep } from '@/server/use-cases/first-run/steps';

const LABELS: Record<FirstRunStep, string> = { incomes: 'Renda', debts: 'Dívidas', bills: 'Contas', savings: 'Guardado' };

type StepState = 'done' | 'current' | 'next';
const BAR: Record<StepState, string> = { done: 'bg-accent', current: 'bg-white shadow-[inset_0_0_0_2px_var(--color-plum)]', next: 'bg-sky-3' };
const stateOf = (i: number, position: number): StepState => (i < position ? 'done' : i === position ? 'current' : 'next');

/** The design's four bars (docs/screens/first-run.dc.html), yellow on the finished steps and outlined on the current one. Without an account only the first one opens. */
export function StepProgress({ current, locked, onSelect }: { current: FirstRunStep; locked: boolean; onSelect: (s: FirstRunStep) => void }) {
  const position = FIRST_RUN_STEPS.indexOf(current);
  return (
    <ol aria-label="Passos" className="m-0 grid list-none grid-cols-4 gap-2 p-0">
      {FIRST_RUN_STEPS.map((step, i) => (
        <li key={step}>
          <button
            type="button" onClick={() => onSelect(step)} disabled={locked && i > 0} aria-current={step === current ? 'step' : undefined}
            className={`flex min-h-11 w-full flex-col gap-1.5 border-0 bg-transparent p-0 text-left text-sm ${i <= position ? 'font-bold text-plum' : 'text-muted'}`}
          >
            <span aria-hidden="true" data-state={stateOf(i, position)} className={`h-2 w-full rounded ${BAR[stateOf(i, position)]}`} />
            {LABELS[step]}
          </button>
        </li>
      ))}
    </ol>
  );
}
