import { addMonths } from '@dape/core';
import type { InstallmentPlan, ReferenceMonth } from '@dape/core';
import type { Bills } from '@/server/use-cases/bills/get-bills';
import { shortBrl } from '../money';
import { monthFrom } from '../months';
import { planProgress, rangeInWords, reliefDetail, reliefHeadline } from './wording';

/** One block per installment: the ones already charged are filled. The words below say the same. */
function PlanRow({ plan, today }: { plan: InstallmentPlan; today: ReferenceMonth }) {
  const { charged, left } = planProgress(plan, today);
  return (
    <li className="border-t border-line-light py-3.5">
      <div className="flex items-baseline justify-between gap-3 text-[17px]">
        <strong className="min-w-0 break-words">{plan.description}</strong>{' '}
        <span className="whitespace-nowrap">{shortBrl(plan.amount)} por mês</span>
      </div>
      <div aria-hidden="true" data-blocks={plan.transactionId} className={`my-2 flex ${plan.count > 24 ? 'gap-px' : 'gap-1'}`}>
        {Array.from({ length: plan.count }, (_, i) => {
          const done = i < plan.count - plan.remaining;
          return <span key={i} data-charged={done} className={`h-3 max-w-9 flex-1 rounded-[3px] border ${done ? 'border-plum bg-plum' : 'border-installments'}`} />;
        })}
      </div>
      <p className="m-0 flex flex-wrap justify-between gap-x-3 text-[15px]"><span className="text-muted">{charged}</span>{' '}<span>{left}</span></p>
    </li>
  );
}

/** The installments: the month that frees the most, the blocks of each plan and what leaves in each stretch of months. */
export function InstallmentsSection({ installments, today }: { installments: Bills['installments']; today: ReferenceMonth }) {
  const { plans, ranges, relief } = installments;
  const last = ranges.at(-1);
  if (last === undefined) return null;
  return (
    <section aria-labelledby="installments-title" className="pt-10">
      <h2 id="installments-title" className="m-0 pb-2 font-heading text-[26px] leading-[1.2] font-bold text-balance">{reliefHeadline(installments, today)}</h2>
      <p className="m-0 pb-4 text-[17px] leading-[1.5] break-words">{reliefDetail(installments, today)}</p>
      <ul className="m-0 list-none p-0">{plans.map((p) => <PlanRow key={p.transactionId} plan={p} today={today} />)}</ul>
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
