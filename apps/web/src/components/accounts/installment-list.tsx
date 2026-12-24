import { formatBrl, monthInWords } from '@dape/core';
import type { InstallmentsSummary } from '@/server/use-cases/get-accounts-payable';
import { shortMonth } from '../months';

/** Installments on a sky card (docs/screens/accounts.dc.html): one bar per installment, from the current month to the month it ends. */
export function InstallmentList({ installments }: { installments: InstallmentsSummary }) {
  if (installments.items.length === 0) return null;
  const months = Math.max(1, installments.timeline.length);
  const width = (remaining: number) => `${Math.round((Math.min(remaining, months) / months) * 10000) / 100}%`;
  return (
    <section aria-labelledby="title-installments" className="flex flex-col gap-3">
      <h2 id="title-installments" className="m-0 font-heading text-xl font-bold">Parcelas</h2>
      <div className="flex flex-col gap-3 rounded-2xl bg-sky p-4">
        {installments.monthWithoutInstallments && (
          <p className="m-0 font-heading text-xl leading-[1.2] font-bold">Em {monthInWords(installments.monthWithoutInstallments)} não sobra nenhuma parcela.</p>
        )}
        <p className="m-0 text-[15px] leading-[1.4]">{installments.title}: {formatBrl(installments.monthlyTotal)} por mês</p>
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {installments.items.map((i) => (
            <li key={i.transactionId} className="flex flex-col gap-1">
              <div className="flex justify-between gap-3 text-[15px]">
                <span>{i.description} · acaba em {monthInWords(i.endAt)} ({i.remaining} restantes)</span>
                <span className="font-bold whitespace-nowrap">{formatBrl(i.installmentAmount)}</span>
              </div>
              <div className="h-3 rounded-md bg-sky-3/50">
                <div data-barra={i.transactionId} className="h-3 rounded-md bg-plum" style={{ width: width(i.remaining) }} />
              </div>
            </li>
          ))}
        </ul>
        <ol aria-label="Linha do tempo das parcelas" className="m-0 grid list-none p-0 text-center text-[13px]" style={{ gridTemplateColumns: `repeat(${months}, minmax(0, 1fr))` }}>
          {installments.timeline.map((m) => (
            <li key={m.referenceMonth} data-active={m.active.length} aria-label={`${monthInWords(m.referenceMonth)}: ${m.active.length} parcela(s)`}>{shortMonth(m.referenceMonth)}</li>
          ))}
        </ol>
      </div>
    </section>
  );
}
