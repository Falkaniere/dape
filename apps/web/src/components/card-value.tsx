import { formatBR } from '@dape/core';
import type { Cents } from '@dape/core';

/** Every displayed value goes through `formatBR` (the number comes from the core, never from the AI). */
export function CardValue({ label, cents }: { label: string; cents: Cents }) {
  return (
    <div className="rounded-2xl bg-white p-4">
      <p className="text-sm text-text-2">{label}</p>
      <p className="font-title text-2xl font-bold text-plum">{formatBR(cents)}</p>
    </div>
  );
}
