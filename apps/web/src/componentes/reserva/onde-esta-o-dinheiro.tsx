import { formatarBR } from '@dape/core';
import type { Reserva } from '@/server/casos-de-uso/obter-reserva';
import { TEXTO_DE_NAO_RECOMENDACAO } from '@/server/casos-de-uso/obter-reserva';
import { Botao } from '../botao';
import { InformarSaldo } from './informar-saldo';

export function OndeEstaODinheiro({ reserva }: { reserva: Reserva }) {
  return (
    <section aria-labelledby="titulo-onde" className="flex flex-col gap-3">
      <h2 id="titulo-onde" className="font-titulo text-xl font-bold">Onde seu dinheiro está</h2>
      <ul className="flex flex-col gap-3">
        {reserva.contas.map((c) => (
          <li key={c.id} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex justify-between">
              <span className="font-bold">{c.nome}</span>
              <span>{c.saldo === null ? 'Sem saldo informado' : formatarBR(c.saldo)}</span>
            </div>
            <p className="text-sm text-[var(--cor-texto-2)]">{c.entraNoCaixa ? 'Entra no caixa e na posição.' : 'Entra só na posição, não no caixa.'}</p>
            <InformarSaldo contaId={c.id} nomeDaConta={c.nome} />
          </li>
        ))}
        <li className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex justify-between"><span className="font-bold">Tesouro, CDB, ações</span><span>Nada lançado ainda</span></div>
          <Botao type="button" disabled>Lançar investimento (em breve)</Botao>
        </li>
      </ul>
      <p className="text-sm text-[var(--cor-texto-2)]">{TEXTO_DE_NAO_RECOMENDACAO}</p>
    </section>
  );
}
