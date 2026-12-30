import Link from 'next/link';
import { cents, formatBrl } from '@dape/core';
import type { Cents } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { weekdayAndDay } from '../day-wording';
import { shortBrl } from '../money';
import { HATCHED_ALERT } from '../styles';
import { CeilingEstimate } from './ceiling-estimate';
import { WarningIcon } from './icons';
import { amountSize, monthName, statementNoun } from './wording';

function comparison(highlight: StatementHighlight): string {
  const { current, ceiling, referenceMonth } = highlight;
  const { one } = statementNoun(highlight);
  const now = `${one ? 'A fatura está' : 'As faturas estão'} em ${shortBrl(current)}.`;
  if (ceiling >= 0) return `${now} O teto é ${shortBrl(ceiling)}.`;
  return `${now} Mesmo sem ${one ? 'ela' : 'elas'}, ${monthName(referenceMonth)} já terminaria em ${shortBrl(ceiling)}.`;
}

/** Up to the ceiling in plum, what passed hatched in red. Without room below the ceiling, or without purchases, there is nothing to compare. */
function ExcessBar({ ceiling, excess }: { ceiling: number; excess: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div aria-hidden="true" className="flex h-5 overflow-hidden rounded-md">
        <div className="bg-plum" style={{ flex: `${ceiling} 0 0` }} />
        <div className={HATCHED_ALERT} style={{ flex: `${excess} 0 0` }} />
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 text-[14px]">
        <span>Até o teto, {shortBrl(cents(ceiling))}</span><strong className="text-alert">{shortBrl(cents(excess))} além do teto</strong>
      </div>
    </div>
  );
}

/** How the month ends from here: with nothing else bought and, with a history, going on as usual. */
function MonthEndComparison({ highlight: { left, pace, referenceMonth, statements } }: { highlight: StatementHighlight }) {
  const month = monthName(referenceMonth);
  const lastClosing = statements.map((x) => x.closesAt).sort().at(-1);
  const column = (label: string, amount: Cents) => (
    <div className="flex flex-col">
      <span className="text-[14px] text-muted">{label}</span>{' '}
      <strong className={`font-heading text-[22px] whitespace-nowrap ${amount < 0 ? 'text-alert' : ''}`}>{shortBrl(amount)}</strong>
    </div>
  );
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-white px-4 py-3">
      <p className="m-0 text-base font-bold">{month.charAt(0).toUpperCase() + month.slice(1)} termina em</p>
      <div className="grid grid-cols-2 gap-3 pt-1">
        {column('Se não gastar mais', left)}
        {pace !== null && column('Se continuar assim', pace.monthEnd)}
      </div>
      {pace !== null && lastClosing !== undefined && (
        <p className="m-0 pt-2 text-[14px] leading-[1.35] text-muted">
          O ritmo é uma estimativa: cerca de {formatBrl(pace.perDay).replace(/,00$/, '')} por dia até {weekdayAndDay(lastClosing)}.
        </p>
      )}
    </div>
  );
}

/** Agora when the statement passed the ceiling (docs/redesign/screens/02-now-above-ceiling.png). */
export function AboveCeiling({ highlight }: { highlight: StatementHighlight }) {
  const excess = cents(-highlight.left);
  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex flex-col gap-1 bg-alert px-5 pt-3.5 pb-[18px] text-white lg:mx-5 lg:rounded-2xl">
        <p className="m-0 flex items-center gap-1.5 text-[15px] font-bold"><WarningIcon /><span>Acima do teto</span></p>
        <h2 data-tour="number" className="m-0 flex flex-col font-heading text-[24px] leading-[1.15] xl:text-[30px] font-bold">
          <span>Passou</span>{' '}<span className={`leading-none font-extrabold ${amountSize(shortBrl(excess))}`}>{shortBrl(excess)}</span>{' '}<span>do teto {statementNoun(highlight).ofIt}</span>
        </h2>
        <p className="m-0 pt-0.5 text-[17px] leading-[1.4]">{comparison(highlight)}</p>
      </div>
      <div className="flex flex-col gap-3.5 px-5">
        {highlight.ceiling >= 0 && <ExcessBar ceiling={highlight.ceiling} excess={excess} />}
        <MonthEndComparison highlight={highlight} />
        <CeilingEstimate highlight={highlight} />
        <Link href="/spending" className="flex min-h-13 items-center justify-center rounded-xl bg-plum px-4 text-[17px] font-bold text-white no-underline">Ver o que está pesando</Link>
        {/* On a computer the Conversa is already beside. */}
        <Link href="/chat?ask=cover" className="flex lg:hidden min-h-11 items-center self-center text-base text-plum underline underline-offset-[3px]">Perguntar como cobrir os {shortBrl(excess)}</Link>
      </div>
    </div>
  );
}
