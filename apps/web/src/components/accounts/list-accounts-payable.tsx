import { formatBR } from '@dape/core';
import type { PeriodPayable } from '@/server/use-cases/get-accounts-payable';

/** Accounts payable by period (docs/telas/Contas.dc.html): big day, weekday, description and amount. */
export function ListAccountsPayable({ periods }: { periods: PeriodPayable[] }) {
  return (
    <section aria-labelledby="title-payable" className="flex flex-col gap-5">
      <h2 id="title-payable" className="m-0 font-title text-[26px] font-bold">Contas a pagar</h2>
      {periods.length === 0 && <p className="text-text-2">Nada a pagar por enquanto.</p>}
      {periods.map((p) => (
        <div key={p.title}>
          <div className="mb-2 flex justify-between gap-3 text-[17px] font-bold">
            <h3 className="m-0 text-[17px] font-bold">{p.title}</h3>
            <span>{formatBR(p.total)}</span>
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {p.items.map((i) => (
              <li key={`${i.commitmentId}-${i.due}`} className="flex min-h-[54px] items-center gap-3.5 border-t border-line py-1.5">
                <span className="w-[34px] flex-none text-center leading-[1.1]">
                  <span className="block font-title text-xl font-bold">{i.day}</span>{' '}
                  <span className="text-[13px] text-text-2">{i.weekDay}</span>
                </span>
                <span className="flex-1 text-[17px] leading-[1.25]">{i.description}</span>
                <span className="text-[17px] font-bold whitespace-nowrap">{formatBR(i.value)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
