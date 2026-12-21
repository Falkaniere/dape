import { formatBrl } from '@dape/core';
import type { Cents } from '@dape/core';

/** Every displayed amount goes through `formatBrl` (the number comes from the core, never from the AI). */
export function AmountCard({ label, cents }: { label: string; cents: Cents }) {
  return (
    <div className="rounded-2xl bg-white p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="font-heading text-2xl font-bold text-plum">{formatBrl(cents)}</p>
    </div>
  );
}
