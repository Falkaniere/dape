import { formatBrl } from '@dape/core';
import type { PayablePeriod } from '@/server/use-cases/get-accounts-payable';

export function AccountsPayableList({ periods }: { periods: PayablePeriod[] }) {
  return (
    <section aria-labelledby="title-payable" className="flex flex-col gap-4">
      <h2 id="title-payable" className="font-titulo text-xl font-bold">Contas a pagar</h2>
      {periods.length === 0 && <p className="text-[var(--cor-texto-2)]">Nada a pagar por enquanto.</p>}
      {periods.map((p) => (
        <div key={p.title} className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex justify-between font-bold">
            <h3>{p.title}</h3>
            <span>{formatBrl(p.total)}</span>
          </div>
          <ul className="mt-2 flex flex-col gap-1">
            {p.items.map((i) => (
              <li key={`${i.billId}-${i.due}`} className="flex justify-between">
                <span>{i.day} {i.weekDay} · {i.description}</span>
                <span>{formatBrl(i.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
