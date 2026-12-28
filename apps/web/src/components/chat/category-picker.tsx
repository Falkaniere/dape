import { NO_CATEGORY, categoryLabel, categoryOptions } from '@/categories';
import type { CategoryOption } from '@/categories';

/** Category of the proposal card, changed in place. Without `onChange` (already confirmed) it is only a label. */
export function CategoryPicker({ value, options = categoryOptions(), onChange, disabled = false }: {
  value: string | null; options?: readonly CategoryOption[]; onChange?: (c: string) => void; disabled?: boolean;
}) {
  if (onChange === undefined) return <span>{value === null ? NO_CATEGORY : categoryLabel(value)}</span>;
  const known = value === null || options.some((o) => o.id === value) ? options : [...options, { id: value, label: categoryLabel(value) }];
  return (
    <span className="relative flex min-w-0">
      <select
        aria-label="Categoria" value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value)}
        className="-my-2 h-11 min-w-0 appearance-none border-0 bg-transparent pr-6 pl-0 text-base text-plum underline decoration-line underline-offset-4"
      >
        {value === null && <option value="" disabled>{NO_CATEGORY}</option>}
        {known.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute top-[7px] right-1">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </span>
  );
}
