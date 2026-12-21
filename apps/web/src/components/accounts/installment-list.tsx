import { formatBrl } from '@dape/core';
import type { InstallmentsSummary } from '@/server/use-cases/get-accounts-payable';
import { monthInWords } from '@dape/core';

export function InstallmentList({ installments }: { installments: InstallmentsSummary }) {
  if (installments.items.length === 0) return null;
  return (
    <section aria-labelledby="title-installments" className="flex flex-col gap-3">
      <h2 id="title-installments" className="font-titulo text-xl font-bold">Parcelas</h2>
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="font-bold">{installments.title}: {formatBrl(installments.monthlyTotal)} por mês</p>
        {installments.monthWithoutInstallments && <p className="text-sm text-[var(--cor-texto-2)]">Em {monthInWords(installments.monthWithoutInstallments)} não sobra nenhuma parcela.</p>}
        <ul className="mt-2 flex flex-col gap-1">
          {installments.items.map((i) => (
            <li key={i.transactionId} className="flex justify-between">
              <span>{i.description} · acaba em {monthInWords(i.endAt)} ({i.remaining} restantes)</span>
              <span>{formatBrl(i.installmentAmount)}</span>
            </li>
          ))}
        </ul>
        <ol aria-label="Linha do tempo das parcelas" className="mt-3 flex gap-1 text-xs">
          {installments.timeline.map((m) => (
            <li key={m.referenceMonth} data-active={m.active.length}>{m.referenceMonth.slice(5)}:{m.active.length}</li>
          ))}
        </ol>
      </div>
    </section>
  );
}
