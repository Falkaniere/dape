import Link from 'next/link';
import { cents } from '@dape/core';
import type { Cents } from '@dape/core';
import { shortBrl } from '../money';

/** Way back and how much still fits, in place of the brand on a phone. */
export function ChatHeader({ left }: { left: Cents | null }) {
  return (
    <header className="sticky top-0 z-10 flex items-center gap-2 bg-mist px-2 pt-2 pb-1 pr-5 lg:px-5 lg:pt-6">
      <Link href="/now" aria-label="Voltar para Agora" className="flex size-11 flex-none items-center justify-center text-plum lg:hidden">
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
      </Link>
      <h1 className="m-0 mr-auto font-heading text-xl font-bold">Conversa</h1>
      {left !== null && (
        <p className={`m-0 text-right text-[15px] ${left < 0 ? 'text-alert' : ''}`}>
          {left < 0 ? <><strong>{shortBrl(cents(-left))}</strong> acima do teto</> : <>Cabem <strong>{shortBrl(left)}</strong></>}
        </p>
      )}
    </header>
  );
}
