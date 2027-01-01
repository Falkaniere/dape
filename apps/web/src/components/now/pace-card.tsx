import Link from 'next/link';
import { cents, formatBrl } from '@dape/core';
import type { Cents } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';
import { CheckIcon, WarningIcon } from './icons';
import { monthName, withoutPaceInWords } from './wording';

const LINK = 'flex min-h-11 items-center self-start text-[15px] text-plum underline underline-offset-[3px]';

function Title({ monthEnd, praise }: { monthEnd: Cents; praise: boolean }) {
  if (monthEnd < 0) {
    return <p className="m-0 flex gap-2 text-base leading-[1.35] font-bold text-alert"><WarningIcon /><span>Se continuar assim, passa {shortBrl(cents(-monthEnd))} do teto</span></p>;
  }
  if (!praise) return null;
  return <p className="m-0 flex gap-2 text-base leading-[1.35] font-bold text-green"><CheckIcon /><span>Se continuar assim, fica dentro do teto</span></p>;
}

function PerDay({ label, amount, alert }: { label: string; amount: Cents; alert?: boolean }) {
  return (
    <div className="flex flex-col">
      <span className="text-[14px] text-muted">{label}</span>{' '}
      <span className={`text-[15px] ${alert ? 'text-alert' : ''}`}><strong className="font-heading text-[22px] whitespace-nowrap">{formatBrl(amount).replace(/,00$/, '')}</strong> por dia</span>
    </div>
  );
}

/** Before a closed statement there is no habit to compare with: only what fits. */
function WithoutHistory({ highlight: { perDay, statements } }: { highlight: StatementHighlight }) {
  const lastClosing = statements.map((x) => x.closesAt).sort().at(-1);
  return (
    <>
      <p className="m-0 text-base leading-[1.35]">
        Para não passar: <strong className="whitespace-nowrap">{formatBrl(perDay)}</strong> por dia{lastClosing !== undefined && `, até dia ${Number(lastClosing.slice(8, 10))}`}
      </p>
      <p className="m-0 pt-1 text-[14px] leading-[1.35] text-muted">Para estimar quanto você gasta por dia, falta uma fatura fechada.</p>
      <Link href="/documents/statements" className={LINK}>Enviar as últimas faturas</Link>
    </>
  );
}

/** What the usual spending does to the statement that still fits. It is an estimate and says so. */
export function PaceCard({ highlight }: { highlight: StatementHighlight }) {
  const { pace, referenceMonth, monthShortfall } = highlight;
  const withoutPace = withoutPaceInWords(highlight);
  const month = monthName(referenceMonth);
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-white px-4 pt-3">
      {pace === null ? <WithoutHistory highlight={highlight} /> : (
        <>
          <Title monthEnd={pace.monthEnd} praise={monthShortfall === null} />
          <div className="grid grid-cols-2 gap-3 py-2">
            <PerDay label="Você costuma gastar" amount={pace.perDay} alert={pace.monthEnd < 0} />
            <PerDay label="Para não passar" amount={highlight.perDay} />
          </div>
          <p className="m-0 text-[14px] leading-[1.35] text-muted">
            Estimativa. {month.charAt(0).toUpperCase() + month.slice(1)} terminaria em <span className="whitespace-nowrap">{shortBrl(pace.monthEnd)}</span>.{withoutPace !== null && ` ${withoutPace}`}
          </p>
          <Link href="/outlook" className={LINK}>Ver a projeção</Link>
        </>
      )}
    </div>
  );
}
