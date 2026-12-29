import Link from 'next/link';
import { cents } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { weekdayAndDay } from '../day-wording';
import { shortBrl } from '../money';
import { CeilingDetail } from './ceiling-detail';
import { CeilingEstimate } from './ceiling-estimate';
import { WarningIcon } from './icons';
import { amountSize, monthName, statementNoun } from './wording';

const HATCHED = 'bg-[repeating-linear-gradient(135deg,var(--color-alert)_0_3px,#fff_3px_7px)]';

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
    <div className="flex flex-col gap-2">
      <div aria-hidden="true" className="flex h-5 overflow-hidden rounded-md">
        <div className="bg-plum" style={{ flex: `${ceiling} 0 0` }} />
        <div className={HATCHED} style={{ flex: `${excess} 0 0` }} />
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 text-[15px]">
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1 bg-alert px-5 pt-4 pb-5 text-white lg:mx-5 lg:rounded-2xl">
        <p className="m-0 flex items-center gap-2 text-base font-bold"><WarningIcon /><span>Acima do teto</span></p>
        <h2 className="m-0 flex flex-col font-heading text-[26px] leading-[1.1] font-bold">
          <span>Passou</span>{' '}<span className={`leading-none font-extrabold ${amountSize(shortBrl(excess))}`}>{shortBrl(excess)}</span>{' '}<span>do teto {statementNoun(highlight).ofIt}</span>
        </h2>
        <p className="m-0 pt-1 text-base leading-[1.4]">{comparison(highlight)}</p>
      </div>
      <div className="flex flex-col gap-5 px-5">
        {highlight.ceiling >= 0 && <ExcessBar ceiling={highlight.ceiling} excess={excess} />}
        <p className="m-0 text-[17px] leading-[1.45]">
          {statementNoun(highlight).one ? 'Se a fatura fechar' : 'Se as faturas fecharem'} assim, {month} termina em <strong className="whitespace-nowrap text-alert">{shortBrl(highlight.left)}</strong>.
          {lastClosing !== undefined && ` Cada real gasto no cartão até ${weekdayAndDay(lastClosing)}, aumenta essa falta.`}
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
