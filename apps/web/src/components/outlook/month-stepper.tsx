import type { OutlookMarks, OutlookStep } from '@dape/core';
import { shortBrl } from '../money';
import { monthFrom } from '../months';
import { markOf } from './wording';

interface Props {
  steps: readonly OutlookStep[];
  marks: OutlookMarks;
  index: number;
  onChange: (index: number) => void;
}

function Arrow({ label, path, disabled, onClick }: { label: string; path: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="flex size-12 flex-none items-center justify-center border-0 bg-transparent text-plum disabled:opacity-30">
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
    </button>
  );
}

/** One month at a time: its name, what is special about it and the balance it ends with. */
export function MonthStepper({ steps, marks, index, onChange }: Props) {
  const step = steps[index];
  const [first] = steps;
  if (!step || !first) return null;
  const mark = markOf(step.referenceMonth, marks);
  const name = monthFrom(first.referenceMonth, step.referenceMonth);
  const text = shortBrl(step.endBalance);
  return (
    <div className="flex items-center justify-between gap-1 px-1.5 pb-3">
      <Arrow label="Mês anterior" path="m15 6-6 6 6 6" disabled={index === 0} onClick={() => onChange(index - 1)} />
      <p aria-live="polite" className="m-0 flex min-w-0 flex-col items-center text-center">
        <span className="text-base">{name.charAt(0).toUpperCase() + name.slice(1)}{mark !== null && `, ${mark}`}</span>{' '}
        <strong className={`font-heading ${text.length > 12 ? 'text-[26px]' : 'text-[34px]'} leading-[1.15] whitespace-nowrap ${step.endBalance < 0 ? 'text-alert' : ''}`}>{text}</strong>
      </p>
      <Arrow label="Próximo mês" path="m9 6 6 6-6 6" disabled={index === steps.length - 1} onClick={() => onChange(index + 1)} />
    </div>
  );
}
