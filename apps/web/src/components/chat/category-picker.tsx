import { NO_CATEGORY, categoryLabel, categoryOptions } from '@/categories';

const PILL = 'rounded-full bg-sky text-base text-plum';

/** Category pill of the proposal card. Without `onChange` (already confirmed) it is only a label. */
export function CategoryPicker({ value, onChange, disabled = false }: { value: string | null; onChange?: (c: string) => void; disabled?: boolean }) {
  if (onChange === undefined) return <span className={`${PILL} px-3 py-1`}>{value === null ? NO_CATEGORY : categoryLabel(value)}</span>;
  return (
    <span className="relative flex min-w-0">
      <select
        aria-label="Categoria" value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value)}
        className={`${PILL} h-11 min-w-0 appearance-none border-0 pr-8 pl-3`}
      >
        {value === null && <option value="" disabled>{NO_CATEGORY}</option>}
        {categoryOptions(value === null ? [] : [value]).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute top-[15px] right-3">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </span>
  );
}
