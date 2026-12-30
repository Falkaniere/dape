import { shortBrl } from '../money';
import { HATCHED_PLUM } from '../styles';
import type { StatementHighlight } from '@/server/use-cases/get-now';

/** What the statement has and what still fits, up to the ceiling. The legend says in words what the drawing shows. */
export function StatementBar({ highlight: { parts, left } }: { highlight: StatementHighlight }) {
  const thirdParties = parts.people.length === 1 ? `De ${parts.people[0]}` : 'De terceiros';
  const segments = [
    { label: 'Gastos', amount: parts.spending, style: 'bg-plum', border: 'border-plum' },
    { label: 'Parcelas', amount: parts.installments, style: 'bg-installments', border: 'border-installments' },
    { label: thirdParties, amount: parts.thirdParties, style: HATCHED_PLUM, border: 'border-plum' },
    { label: 'Ainda cabe', amount: left, style: 'bg-green-soft', border: 'border-green' },
  ].filter((s) => s.amount !== 0);
  return (
    <div className="flex flex-col gap-2.5">
      <div aria-hidden="true" className="flex h-5 overflow-hidden rounded-md bg-green-soft">
        {segments.map((s) => <div key={s.label} className={s.style} style={{ flex: `${Math.max(0, s.amount)} 0 0` }} />)}
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-1.5 p-0 text-[15px]">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span aria-hidden="true" className={`size-3 flex-none rounded-[3px] border ${s.border} ${s.style}`} />
            <span className="min-w-0 break-words">{s.label} <span className="whitespace-nowrap">{shortBrl(s.amount)}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
