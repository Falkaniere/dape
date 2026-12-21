import { formatBrl } from '@dape/core';
import type { Reserve } from '@/server/use-cases/get-reserve';
import { NO_RECOMMENDATION_TEXT } from '@/server/use-cases/get-reserve';
import { Button } from '../button';
import { ReportBalance } from './report-balance';

export function WhereIsTheMoney({ reserve }: { reserve: Reserve }) {
  return (
    <section aria-labelledby="title-where" className="flex flex-col gap-3">
      <h2 id="title-where" className="font-titulo text-xl font-bold">Onde seu dinheiro está</h2>
      <ul className="flex flex-col gap-3">
        {reserve.accounts.map((c) => (
          <li key={c.id} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex justify-between">
              <span className="font-bold">{c.name}</span>
              <span>{c.balance === null ? 'Sem saldo informado' : formatBrl(c.balance)}</span>
            </div>
            <p className="text-sm text-[var(--cor-texto-2)]">{c.inCash ? 'Entra no caixa e na posição.' : 'Entra só na posição, não no caixa.'}</p>
            <ReportBalance accountId={c.id} accountName={c.name} />
          </li>
        ))}
        <li className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex justify-between"><span className="font-bold">Tesouro, CDB, ações</span><span>Nada lançado ainda</span></div>
          <Button type="button" disabled>Lançar investimento (em breve)</Button>
        </li>
      </ul>
      <p className="text-sm text-[var(--cor-texto-2)]">{NO_RECOMMENDATION_TEXT}</p>
    </section>
  );
}
