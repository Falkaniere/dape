import Link from 'next/link';
import { cents, formatBrl, monthInWords } from '@dape/core';
import type { Projection, Step } from '@dape/core';
import { fullMonth } from '../months';

const TITLE = 'm-0 font-heading text-[32px] leading-[1.06] font-extrabold text-balance';
const LOWER_TITLE = 'm-0 font-heading text-[26px] leading-[1.1] font-bold text-balance';
const LINK = 'flex min-h-11 items-center self-start font-bold text-plum underline underline-offset-4';

/** How far this month ends from the floor. */
function distanceToFloor(current: Step | undefined): string {
  if (current === undefined) return '';
  if (current.monthEndPosition >= 0) return 'Você termina este mês fora do buraco.';
  return `Faltam ${formatBrl(cents(-current.monthEndPosition))} até o chão.`;
}

/** Map header, over the sky. Never shows an exit month when the core says there is none. */
export function OutputHeader({ projection }: { projection: Projection }) {
  if (projection.type === 'incomplete') {
    return (
      <header className="flex flex-col gap-2">
        <h2 className={LOWER_TITLE}>Faltam alguns dados para desenhar o seu mapa</h2>
        <ul className="list-disc pl-5 text-base leading-[1.4]">
          {projection.pendingItems.map((p) => <li key={`${p.type}-${p.id}`}>{p.description}</li>)}
        </ul>
        <Link href="/first-run" className={LINK}>Completar meus dados</Link>
      </header>
    );
  }
  if (projection.exitMonth !== null) {
    const [, year] = monthInWords(projection.exitMonth).split(' de ');
    const month = fullMonth(projection.exitMonth);
    return (
      <header className="flex flex-col gap-1.5">
        <h2 className={TITLE}>Você sai do buraco em {month.toLowerCase()}</h2>
        <p className="text-base leading-[1.4]">{`${month} de ${year}. ${distanceToFloor(projection.steps[0])}`.trimEnd()}</p>
      </header>
    );
  }
  if (projection.noExitReason === 'grows_debt') {
    return (
      <header className="flex flex-col gap-2">
        <h2 className={LOWER_TITLE}>Com esse ritmo a dívida cresce. Vamos ver o que muda isso.</h2>
        <Link href="/chat" className={LINK}>Conversar sobre isso</Link>
      </header>
    );
  }
  return <header><h2 className={LOWER_TITLE}>Mais de 10 anos neste ritmo.</h2></header>;
}
