import type { InputHTMLAttributes, ReactNode } from 'react';
import { FIELD, LABEL } from '../styles';

/** Label, required input and an optional hint, already tied together for screen readers. */
export function FormField({ id, label, hint, ...input }: { id: string; label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={LABEL}>{label}</label>
      <input id={id} name={id} className={FIELD} required aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="m-0 text-sm leading-[1.4] text-muted">{hint}</p>}
    </div>
  );
}

export function SelectField({ id, label, children, ...select }: { id: string; label: string; value?: string; onChange?: (value: string) => void; children: ReactNode }) {
  const { value, onChange } = select;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={LABEL}>{label}</label>
      <select id={id} name={id} className={FIELD} value={value} onChange={onChange && ((e) => onChange(e.target.value))}>{children}</select>
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  return message === null ? null : <p role="alert" className="m-0 rounded-xl bg-sky px-4 py-3">{message}</p>;
}
