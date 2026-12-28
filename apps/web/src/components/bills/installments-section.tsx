import { addMonths } from '@dape/core';
import type { InstallmentPlan, ReferenceMonth } from '@dape/core';
import type { Bills } from '@/server/use-cases/bills/get-bills';
import { shortBrl } from '../money';
import { monthFrom, shortMonth } from '../months';
import { planDetail, rangeInWords, reliefDetail, reliefHeadline } from './wording';

/** The axis stops here: the text of each plan says when a longer one ends. */
const MAX_MONTHS = 12;

function monthsShown(byMonth: Bills['installments']['byMonth']): ReferenceMonth[] {
  const [first] = byMonth;
  return first === undefined ? [] : Array.from({ length: Math.min(MAX_MONTHS, byMonth.length + 1) }, (_, i) => addMonths(first.referenceMonth, i));
}

function PlanRow({ plan, months, today }: { plan: InstallmentPlan; months: readonly ReferenceMonth[]; today: ReferenceMonth }) {
  const start = addMonths(plan.endsAt, 1 - plan.remaining);
  const width = (test: (m: ReferenceMonth) => boolean): string => `${Math.round((months.filter(test).length / months.length) * 10_000) / 100}%`;
  return (
    <li className="border-t border-line-light py-3.5">
      <div className="flex items-baseline justify-between gap-3 text-[17px]">
        <strong className="min-w-0 break-words">{plan.description}</strong>{' '}
        <span className="whitespace-nowrap">{shortBrl(plan.amount)} por mês</span>
      </div>
      <div aria-hidden="true" data-bar={plan.transactionId} className="my-2 h-2.5 rounded-[4px] bg-plum" style={{ marginLeft: width((m) => m < start), width: width((m) => m >= start && m <= plan.endsAt) }} />
      <p className="m-0 text-[15px] text-muted">{planDetail(plan, today)}</p>
    </li>
  );
}

/** The installments: the month that frees the most, one bar per plan and what leaves in each stretch of months. */
export function InstallmentsSection({ installments, today }: { installments: Bills['installments']; today: ReferenceMonth }) {
  const { plans, byMonth, ranges, relief } = installments;
  const months = monthsShown(byMonth);
  const last = ranges.at(-1);
  if (last === undefined) return null;
  return (
    <section aria-labelledby="installments-title" className="pt-10">
      <h2 id="installments-title" className="m-0 pb-2 font-heading text-[26px] leading-[1.2] font-bold text-balance">{reliefHeadline(installments, today)}</h2>
      <p className="m-0 pb-4 text-[17px] leading-[1.5] break-words">{reliefDetail(installments, today)}</p>
      <div aria-hidden="true" className="grid pb-2 text-center text-[14px] text-muted" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
        {months.map((m) => <span key={m}>{shortMonth(m)}</span>)}
      </div>
      <ul className="m-0 list-none p-0">{plans.map((p) => <PlanRow key={p.transactionId} plan={p} months={months} today={today} />)}</ul>
      <table className="mt-5 w-full border-collapse text-left text-[17px]">
        <thead><tr className="border-b border-plum"><th scope="col" className="py-2.5 font-bold">Meses</th><th scope="col" className="py-2.5 text-right font-bold">Parcelas por mês</th></tr></thead>
        <tbody>
          {ranges.map((r) => {
            const freed = r.from === relief?.referenceMonth;
            return (
              <tr key={r.from} className={`border-b border-line-light ${freed ? 'font-bold' : ''}`}>
                <td className="py-3">{rangeInWords(r, today)}</td><td className="py-3 text-right whitespace-nowrap">{r.amount === 0 ? 'nenhuma' : shortBrl(r.amount)}</td>
              </tr>
            );
          })}
          <tr><td className="py-3">A partir de {monthFrom(today, addMonths(last.to, 1))}</td><td className="py-3 text-right">nenhuma</td></tr>
        </tbody>
      </table>
    </section>
  );
}
