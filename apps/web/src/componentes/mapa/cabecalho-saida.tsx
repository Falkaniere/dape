import Link from 'next/link';
import { mesPorExtenso } from '@dape/core';
import type { Projecao } from '@dape/core';

/** Cabeçalho do Mapa. Nunca mostra mês de saída quando o core diz que não existe. */
export function CabecalhoSaida({ projecao }: { projecao: Projecao }) {
  if (projecao.tipo === 'incompleta') {
    return (
      <header className="flex flex-col gap-2">
        <h2 className="font-titulo text-2xl font-bold">Faltam alguns dados para desenhar o seu mapa</h2>
        <ul className="list-disc pl-5">
          {projecao.pendencias.map((p) => <li key={`${p.tipo}-${p.id}`}>{p.descricao}</li>)}
        </ul>
        <Link href="/conversa" className="min-h-11 font-bold underline">Responder na conversa</Link>
      </header>
    );
  }
  if (projecao.mesSaida !== null) {
    return <header><h2 className="font-titulo text-3xl font-extrabold">Você sai do buraco em {mesPorExtenso(projecao.mesSaida)}</h2></header>;
  }
  if (projecao.motivoSemSaida === 'divida_cresce') {
    return (
      <header className="flex flex-col gap-2">
        <h2 className="font-titulo text-2xl font-bold">Com esse ritmo a dívida cresce. Vamos ver o que muda isso.</h2>
        <Link href="/conversa" className="flex min-h-11 items-center font-bold underline">Conversar sobre isso</Link>
      </header>
    );
  }
  return <header><h2 className="font-titulo text-2xl font-bold">Mais de 10 anos neste ritmo.</h2></header>;
}
