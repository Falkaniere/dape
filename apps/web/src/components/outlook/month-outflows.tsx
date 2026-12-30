import type { Ref } from 'react';
import type { OutlookStep } from '@dape/core';
import { shortBrl } from '../money';
import { fullMonth } from '../months';
import { outflowLines, plainAmount } from './wording';

/** What makes up the outflows of one month: each line says whether it is known, planned or an estimate. */
export function MonthOutflows({ step, ref, inline = false }: { step: OutlookStep; ref?: Ref<HTMLElement> | undefined; inline?: boolean }) {
  const lines = outflowLines(step.parts);
  const month = fullMonth(step.referenceMonth);
  return (
    <section ref={ref} aria-label={`O que sai em ${month.toLowerCase()}`} className={`scroll-mb-24 rounded-2xl bg-white px-4 ${inline ? 'py-2' : 'border border-line py-3.5'}`}>
      {!inline && <h2 className="m-0 pb-1 font-heading text-[19px] font-bold">{lines.length === 0 ? `${month}: nada sai` : `${month}: saem ${shortBrl(step.outflows)}`}</h2>}
      {inline && lines.length === 0 && <p className="m-0 py-1">Nada sai.</p>}
      <ul className="m-0 list-none p-0">
        {lines.map((l) => (
          <li key={l.label} className="flex items-baseline justify-between gap-3 py-1 text-base">
            <span>{l.label} <span className="text-[14px] text-muted">{l.basis}</span></span>{' '}
            <span className="whitespace-nowrap tabular-nums">{plainAmount(l.amount)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
