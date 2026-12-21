import { formatBR } from '@dape/core';
import type { Reserve } from '@/server/use-cases/get-reserve';
import { NOT_RECOMMENDATION_TEXT } from '@/server/use-cases/get-reserve';
import { InformBalance } from './inform-balance';

const Line = 'flex flex-col justify-center gap-0.5 border-t border-plum-line py-3 text-[17px]';

/** "Onde seu dinheiro está" on the plum panel (docs/telas/Reserva.dc.html). */
export function WhereThisMoney({ reserve }: { reserve: Reserve }) {
  return (
    <section aria-labelledby="title-where" className="flex flex-1 flex-col gap-1">
      <h2 id="title-where" className="m-0 mb-1.5 font-title text-xl font-bold">Onde seu dinheiro está</h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {reserve.accounts.map((c) => (
          <li key={c.id} className={Line}>
            <div className="flex items-center justify-between gap-3">
              <span>{c.name}</span>
              <strong className="whitespace-nowrap">{c.balance === null ? 'Sem saldo informado' : formatBR(c.balance)}</strong>
            </div>
            <p className="m-0 text-[15px] text-plum-soft">{c.entersInCash ? 'Entra no caixa e na posição.' : 'Entra só na posição, não no caixa.'}</p>
            <details className="mt-1">
              <summary className="flex min-h-11 cursor-pointer items-center text-[15px] text-plum-soft underline underline-offset-4">Atualizar saldo</summary>
              <InformBalance accountId={c.id} accountName={c.name} />
            </details>
          </li>
        ))}
        <li className={Line}>
          <span>Tesouro, CDB, ações</span>
          <span className="text-[15px] text-plum-soft">Nada lançado ainda</span>
        </li>
      </ul>
      <button type="button" disabled className="mt-2 h-12 rounded-[10px] border border-plum-soft bg-transparent text-[17px] font-bold text-plum-soft">
        Lançar investimento (em breve)
      </button>
      <p className="mt-auto pt-6 text-[15px] leading-[1.4] text-plum-soft">{NOT_RECOMMENDATION_TEXT}</p>
    </section>
  );
}
