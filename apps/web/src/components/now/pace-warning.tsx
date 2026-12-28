import Link from 'next/link';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';
import { WarningIcon } from './icons';
import { monthName, statementNoun, withoutPaceInWords } from './wording';

function basis(cycles: number): string {
  return cycles === 1 ? 'a sua última fatura' : `a mediana das suas últimas ${cycles} faturas`;
}

/** What happens if the user keeps spending as usual. It is an estimate and says so. */
export function PaceWarning({ highlight }: { highlight: StatementHighlight }) {
  const { pace, referenceMonth } = highlight;
  const withoutPace = withoutPaceInWords(highlight);
  if (pace === null) return null;
  return (
    <div className="flex gap-3 rounded-2xl border border-line bg-white px-4 pt-3">
      <span className="text-alert"><WarningIcon /></span>
      <div className="flex flex-col">
        <p className="m-0 text-base leading-[1.35]">
          No ritmo atual, {statementNoun(highlight).one ? 'a fatura passa' : 'as faturas passam'} <span className="whitespace-nowrap">{shortBrl(pace.excess)}</span> do teto e {monthName(referenceMonth)} termina em{' '}
          <strong className="whitespace-nowrap text-alert">{shortBrl(pace.monthEnd)}</strong>.
        </p>
        <p className="m-0 pt-1 text-[14px] leading-[1.35] text-muted">
          Estimativa: gastos até hoje e {basis(pace.cycles)}.{withoutPace !== null && ` ${withoutPace}`}
        </p>
        <Link href="/outlook" className="flex min-h-11 items-center self-start text-[15px] text-plum underline underline-offset-[3px]">Ver a projeção</Link>
      </div>
    </div>
  );
}
