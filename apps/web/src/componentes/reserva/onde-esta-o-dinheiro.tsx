import { formatarBR } from '@dape/core';
import type { Reserva } from '@/server/casos-de-uso/obter-reserva';
import { TEXTO_DE_NAO_RECOMENDACAO } from '@/server/casos-de-uso/obter-reserva';
import { InformarSaldo } from './informar-saldo';

const LINHA = 'flex flex-col justify-center gap-0.5 border-t border-ameixa-linha py-3 text-[17px]';

/** "Onde seu dinheiro está" no painel ameixa (docs/telas/Reserva.dc.html). */
export function OndeEstaODinheiro({ reserva }: { reserva: Reserva }) {
  return (
    <section aria-labelledby="titulo-onde" className="flex flex-1 flex-col gap-1">
      <h2 id="titulo-onde" className="m-0 mb-1.5 font-titulo text-xl font-bold">Onde seu dinheiro está</h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {reserva.contas.map((c) => (
          <li key={c.id} className={LINHA}>
            <div className="flex items-center justify-between gap-3">
              <span>{c.nome}</span>
              <strong className="whitespace-nowrap">{c.saldo === null ? 'Sem saldo informado' : formatarBR(c.saldo)}</strong>
            </div>
            <p className="m-0 text-[15px] text-ameixa-suave">{c.entraNoCaixa ? 'Entra no caixa e na posição.' : 'Entra só na posição, não no caixa.'}</p>
            <details className="mt-1">
              <summary className="flex min-h-11 cursor-pointer items-center text-[15px] text-ameixa-suave underline underline-offset-4">Atualizar saldo</summary>
              <InformarSaldo contaId={c.id} nomeDaConta={c.nome} />
            </details>
          </li>
        ))}
        <li className={LINHA}>
          <span>Tesouro, CDB, ações</span>
          <span className="text-[15px] text-ameixa-suave">Nada lançado ainda</span>
        </li>
      </ul>
      <button type="button" disabled className="mt-2 h-12 rounded-[10px] border border-ameixa-suave bg-transparent text-[17px] font-bold text-ameixa-suave">
        Lançar investimento (em breve)
      </button>
      <p className="mt-auto pt-6 text-[15px] leading-[1.4] text-ameixa-suave">{TEXTO_DE_NAO_RECOMENDACAO}</p>
    </section>
  );
}
