import Link from 'next/link';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';
import { WarningIcon } from './icons';
import { monthName } from './wording';

function basis(cycles: number): string {
  return cycles === 1 ? 'a sua última fatura' : `a mediana das suas últimas ${cycles} faturas`;
}

/** What happens if the user keeps spending as usual. It is an estimate and says so. */
export function PaceWarning({ highlight: { pace, referenceMonth, cardsWithoutPace } }: { highlight: StatementHighlight }) {
  if (pace === null) return null;
  return (
    <div className="flex gap-3 rounded-2xl border border-line bg-white p-4">
      <span className="text-alert"><WarningIcon /></span>
      <div className="flex flex-col">
        <p className="m-0 text-[17px] leading-[1.4]">
          No ritmo atual, a fatura passa {shortBrl(pace.excess)} do teto e {monthName(referenceMonth)} termina em{' '}
          <strong className="whitespace-nowrap text-alert">{shortBrl(pace.monthEnd)}</strong>.
        </p>
        <p className="m-0 pt-1.5 text-[14px] leading-[1.4] text-muted">
          Estimativa: gastos até hoje e {basis(pace.cycles)}.{cardsWithoutPace.length > 0 && ` Sem histórico, ${cardsWithoutPace.join(' e ')} fica de fora.`}
        </p>
        <Link href="/map" className="flex min-h-11 items-center self-start text-[15px] text-plum underline underline-offset-[3px]">Ver a projeção</Link>
      </div>
    </div>
  );
}
