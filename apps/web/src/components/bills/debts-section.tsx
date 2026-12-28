import type { ReferenceMonth } from '@dape/core';
import type { GrowingDebt } from '@/server/use-cases/bills/get-bills';
import { shortBrl } from '../money';
import { debtLines } from './wording';

/** Debts that charge interest: how much is owed, what a month costs and when it ends. */
export function DebtsSection({ debts, today }: { debts: readonly GrowingDebt[]; today: ReferenceMonth }) {
  if (debts.length === 0) return null;
  return (
    <section aria-labelledby="debts-title" className="pt-10">
      <h2 id="debts-title" className="m-0 pb-3 font-heading text-[26px] leading-[1.2] font-bold">Dívidas com juros</h2>
      <ul className="m-0 list-none p-0">
        {debts.map((d) => (
          <li key={d.id} className="border-t border-line-light py-3.5">
            <div className="flex items-baseline justify-between gap-3 text-[17px]">
              <strong className="min-w-0 break-words">{d.name}</strong>{' '}
              {d.balance !== null && <strong className="whitespace-nowrap">{shortBrl(d.balance)}</strong>}
            </div>
            {debtLines(d, today).map((line) => <p key={line} className="m-0 pt-1 text-[15px] leading-[1.4] text-muted">{line}</p>)}
          </li>
        ))}
      </ul>
    </section>
  );
}
