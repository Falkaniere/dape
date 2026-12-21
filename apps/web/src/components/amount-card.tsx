import { formatBrl } from '@dape/core';
import type { Cents } from '@dape/core';

/** Every displayed amount goes through `formatBrl` (the number comes from the core, never from the AI). */
export function AmountCard({ label, cents }: { label: string; cents: Cents }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-sm text-[var(--cor-texto-2)]">{label}</p>
      <p className="font-titulo text-2xl font-bold text-[var(--cor-texto)]">{formatBrl(cents)}</p>
    </div>
  );
}
