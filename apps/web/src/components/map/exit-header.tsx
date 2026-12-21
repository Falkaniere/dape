import Link from 'next/link';
import { monthBySpelledOut } from '@dape/core';
import type { Projection } from '@dape/core';

const Title = 'm-0 font-title text-[32px] leading-[1.06] font-extrabold text-balance';
const TITLE_SMALLER = 'm-0 font-title text-[26px] leading-[1.1] font-bold text-balance';
const LINK = 'flex min-h-11 items-center self-start font-bold text-plum underline underline-offset-4';

/** Map header, over the sky. Never shows an exit month when the core says there is none. */
export function ExitHeader({ projection }: { projection: Projection }) {
  if (projection.type === 'incomplete') {
    return (
      <header className="flex flex-col gap-2">
        <h2 className={TITLE_SMALLER}>Faltam alguns dados para desenhar o seu mapa</h2>
        <ul className="list-disc pl-5 text-base leading-[1.4]">
          {projection.pendings.map((p) => <li key={`${p.type}-${p.id}`}>{p.description}</li>)}
        </ul>
        <Link href="/chat" className={LINK}>Responder na conversa</Link>
      </header>
    );
  }
  if (projection.exitMonth !== null) {
    return (
      <header className="flex flex-col gap-1.5">
        <h2 className={Title}>Você sai do buraco em {monthBySpelledOut(projection.exitMonth)}</h2>
        <p className="text-base leading-[1.4]">O que você tem menos o que você deve, no fim de cada mês.</p>
      </header>
    );
  }
  if (projection.noExitReason === 'debt_grows') {
    return (
      <header className="flex flex-col gap-2">
        <h2 className={TITLE_SMALLER}>Com esse ritmo a dívida cresce. Vamos ver o que muda isso.</h2>
        <Link href="/chat" className={LINK}>Conversar sobre isso</Link>
      </header>
    );
  }
  return <header><h2 className={TITLE_SMALLER}>Mais de 10 anos neste ritmo.</h2></header>;
}
