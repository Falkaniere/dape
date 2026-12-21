import Link from 'next/link';
import { monthInWords } from '@dape/core';
import type { Projection } from '@dape/core';

/** Map header. Never shows an exit month when the core says there is none. */
export function OutputHeader({ projection }: { projection: Projection }) {
  if (projection.type === 'incomplete') {
    return (
      <header className="flex flex-col gap-2">
        <h2 className="font-titulo text-2xl font-bold">Faltam alguns dados para desenhar o seu mapa</h2>
        <ul className="list-disc pl-5">
          {projection.pendingItems.map((p) => <li key={`${p.type}-${p.id}`}>{p.description}</li>)}
        </ul>
        <Link href="/chat" className="min-h-11 font-bold underline">Responder na conversa</Link>
      </header>
    );
  }
  if (projection.exitMonth !== null) {
    return <header><h2 className="font-titulo text-3xl font-extrabold">Você sai do buraco em {monthInWords(projection.exitMonth)}</h2></header>;
  }
  if (projection.noExitReason === 'grows_debt') {
    return (
      <header className="flex flex-col gap-2">
        <h2 className="font-titulo text-2xl font-bold">Com esse ritmo a dívida cresce. Vamos ver o que muda isso.</h2>
        <Link href="/chat" className="flex min-h-11 items-center font-bold underline">Conversar sobre isso</Link>
      </header>
    );
  }
  return <header><h2 className="font-titulo text-2xl font-bold">Mais de 10 anos neste ritmo.</h2></header>;
}
