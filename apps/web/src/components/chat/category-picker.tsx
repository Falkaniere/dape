import type { Category } from '@/server/validation/transaction-input';

const LABELS: Record<Category, string> = {
  mercado: 'Mercado', restaurantes: 'Comer fora', transporte: 'Transporte', moradia: 'Casa', accounts: 'Contas', saude: 'Saúde',
  educacao: 'Educação', lazer: 'Lazer', compras: 'Compras', debts: 'Dívidas', outros: 'Outros',
};
// The list comes from the labels so that the validation module (zod) stays out of the browser bundle.
const CATEGORIES = Object.keys(LABELS) as Category[];
const NONE = 'Sem categoria';
const PILL = 'rounded-full bg-sky text-base text-plum';

/** Category pill of the proposal card. Without `onChange` (already confirmed) it is only a label. */
export function CategoryPicker({ value, onChange, disabled = false }: { value: Category | null; onChange?: (c: Category) => void; disabled?: boolean }) {
  if (onChange === undefined) return <span className={`${PILL} px-3 py-1`}>{value === null ? NONE : LABELS[value]}</span>;
  return (
    <span className="relative flex min-w-0">
      <select
        aria-label="Categoria" value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value as Category)}
        className={`${PILL} h-11 min-w-0 appearance-none border-0 pr-8 pl-3`}
      >
        {value === null && <option value="" disabled>{NONE}</option>}
        {CATEGORIES.map((c) => <option key={c} value={c}>{LABELS[c]}</option>)}
      </select>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute top-[15px] right-3">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </span>
  );
}
