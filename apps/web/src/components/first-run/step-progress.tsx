import { FIRST_RUN_STEPS } from '@/server/use-cases/first-run/steps';
import type { FirstRunStep } from '@/server/use-cases/first-run/steps';
import { joined } from '../joined';

const LABELS: Record<FirstRunStep, string> = { incomes: 'renda', card: 'cartão', bills: 'contas fixas', savings: 'saldo' };

/** Where the user is, in bars and in words. */
export function StepProgress({ current }: { current: FirstRunStep }) {
  const position = FIRST_RUN_STEPS.indexOf(current);
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden="true" className="grid grid-cols-4 gap-1.5">
        {FIRST_RUN_STEPS.map((step, i) => <span key={step} data-reached={i <= position} className={`h-1.5 rounded ${i <= position ? 'bg-plum' : 'bg-line'}`} />)}
      </div>
      <p className="m-0 text-[14px] text-muted">Passo {position + 1} de {FIRST_RUN_STEPS.length}: {joined(FIRST_RUN_STEPS.map((step) => LABELS[step]))}</p>
    </div>
  );
}
