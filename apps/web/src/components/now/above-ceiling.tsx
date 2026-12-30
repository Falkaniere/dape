import Link from 'next/link';
import { cents } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { weekdayAndDay } from '../day-wording';
import { shortBrl } from '../money';
import { HATCHED_ALERT } from '../styles';
import { CeilingDetail } from './ceiling-detail';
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

/** Agora when the statement passed the ceiling (docs/redesign/screens/02-now-above-ceiling.png). */
export function AboveCeiling({ highlight }: { highlight: StatementHighlight }) {
  const excess = cents(-highlight.left);
  const month = monthName(highlight.referenceMonth);
  const lastClosing = highlight.statements.map((x) => x.closesAt).sort().at(-1);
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
        <p className="m-0 text-lg leading-[1.4]">
          {statementNoun(highlight).one ? 'Se a fatura fechar' : 'Se as faturas fecharem'} assim, {month} termina em <strong className="whitespace-nowrap text-alert">{shortBrl(highlight.left)}</strong>.
          {lastClosing !== undefined && ` Cada real gasto no cartão antes de ${weekdayAndDay(lastClosing)}, aumenta essa falta.`}
        </p>
        <CeilingEstimate highlight={highlight} />
        <Link href="/spending" className="flex min-h-13 items-center justify-center rounded-xl bg-plum px-4 text-[17px] font-bold text-white no-underline">Ver o que está pesando</Link>
        {/* On a computer the Conversa is already beside. */}
        <Link href="/chat" className="flex lg:hidden min-h-11 items-center self-center text-base text-plum underline underline-offset-[3px]">Planejar {month} na conversa</Link>
        <CeilingDetail highlight={highlight} />
      </div>
    </div>
  );
}
