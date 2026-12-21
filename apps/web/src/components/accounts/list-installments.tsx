import { formatBR, monthBySpelledOut } from '@dape/core';
import type { SummaryInstallments } from '@/server/use-cases/get-accounts-payable';
import { monthShort } from '../months';

/** Installments on a sky card (docs/telas/Contas.dc.html): one bar per installment, from the current month to the month it ends. */
export function ListInstallments({ installments }: { installments: SummaryInstallments }) {
  if (installments.items.length === 0) return null;
  const months = Math.max(1, installments.timeLine.length);
  const width = (remaining: number) => `${Math.round((Math.min(remaining, months) / months) * 10000) / 100}%`;
  return (
    <section aria-labelledby="title-installments" className="flex flex-col gap-3">
      <h2 id="title-installments" className="m-0 font-title text-xl font-bold">Parcelas</h2>
      <div className="flex flex-col gap-3 rounded-2xl bg-sky p-4">
        {installments.monthWithoutInstallments && (
          <p className="m-0 font-title text-xl leading-[1.2] font-bold">Em {monthBySpelledOut(installments.monthWithoutInstallments)} não sobra nenhuma parcela.</p>
        )}
        <p className="m-0 text-[15px] leading-[1.4]">{installments.title}: {formatBR(installments.totalMonthly)} por mês</p>
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {installments.items.map((i) => (
            <li key={i.entryId} className="flex flex-col gap-1">
              <div className="flex justify-between gap-3 text-[15px]">
                <span>{i.description} · acaba em {monthBySpelledOut(i.endAt)} ({i.remaining} restantes)</span>
                <span className="font-bold whitespace-nowrap">{formatBR(i.valueInstallment)}</span>
              </div>
              <div className="h-3 rounded-md bg-sky-3/50">
                <div data-bar={i.entryId} className="h-3 rounded-md bg-plum" style={{ width: width(i.remaining) }} />
              </div>
            </li>
          ))}
        </ul>
        <ol aria-label="Linha do tempo das parcelas" className="m-0 grid list-none p-0 text-center text-xs" style={{ gridTemplateColumns: `repeat(${months}, minmax(0, 1fr))` }}>
          {installments.timeLine.map((m) => (
            <li key={m.period} data-active={m.active.length} aria-label={`${monthBySpelledOut(m.period)}: ${m.active.length} parcela(s)`}>{monthShort(m.period)}</li>
          ))}
        </ol>
      </div>
    </section>
  );
}
