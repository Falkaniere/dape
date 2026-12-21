import Link from 'next/link';
import { mesPorExtenso } from '@dape/core';
import type { Projecao } from '@dape/core';

const TITULO = 'm-0 font-titulo text-[32px] leading-[1.06] font-extrabold text-balance';
const TITULO_MENOR = 'm-0 font-titulo text-[26px] leading-[1.1] font-bold text-balance';
const LINK = 'flex min-h-11 items-center self-start font-bold text-ameixa underline underline-offset-4';

/** Cabeçalho do Mapa, sobre o céu. Nunca mostra mês de saída quando o core diz que não existe. */
export function CabecalhoSaida({ projecao }: { projecao: Projecao }) {
  if (projecao.tipo === 'incompleta') {
    return (
      <header className="flex flex-col gap-2">
        <h2 className={TITULO_MENOR}>Faltam alguns dados para desenhar o seu mapa</h2>
        <ul className="list-disc pl-5 text-base leading-[1.4]">
          {projecao.pendencias.map((p) => <li key={`${p.tipo}-${p.id}`}>{p.descricao}</li>)}
        </ul>
        <Link href="/conversa" className={LINK}>Responder na conversa</Link>
      </header>
    );
  }
  if (projecao.mesSaida !== null) {
    return (
      <header className="flex flex-col gap-1.5">
        <h2 className={TITULO}>Você sai do buraco em {mesPorExtenso(projecao.mesSaida)}</h2>
        <p className="text-base leading-[1.4]">O que você tem menos o que você deve, no fim de cada mês.</p>
      </header>
    );
  }
  if (projecao.motivoSemSaida === 'divida_cresce') {
    return (
      <header className="flex flex-col gap-2">
        <h2 className={TITULO_MENOR}>Com esse ritmo a dívida cresce. Vamos ver o que muda isso.</h2>
        <Link href="/conversa" className={LINK}>Conversar sobre isso</Link>
      </header>
    );
  }
  return <header><h2 className={TITULO_MENOR}>Mais de 10 anos neste ritmo.</h2></header>;
}
