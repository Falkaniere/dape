import { cents, formatBrl } from '@dape/core';
import type { Cents } from '@dape/core';

const MAX_IN_REAIS = 300;

/** Slider: only changes local state (the simulation runs in the browser, writing nothing). */
export function SpendingByDay({ value, onChange, disabled = false }: { value: Cents; onChange: (c: Cents) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="spending-by-day" className="font-heading text-[26px] leading-tight font-extrabold">Gasto por dia: {formatBrl(value)}</label>
      <input
        id="spending-by-day" type="range" min={0} max={MAX_IN_REAIS} step={1} value={Math.min(MAX_IN_REAIS, Math.round(value / 100))}
        disabled={disabled} onChange={(e) => onChange(cents(Number(e.target.value) * 100))} className="min-h-11 w-full accent-accent disabled:opacity-60"
      />
    </div>
  );
}
