export type SurplusStrategy = 'avalanche' | 'manual_order';

/** The surplus strategy is a user OPTION; the app does not recommend one. */
export function SurplusChoice({ amount: value, onChange }: { amount: SurplusStrategy; onChange: (e: SurplusStrategy) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-bold">Para onde vai a sobra do mês?</legend>
      <label className="flex min-h-11 items-start gap-2">
        <input type="radio" name="surplus" checked={value === 'avalanche'} onChange={() => onChange('avalanche')} />
        <span>Primeiro a dívida com juros mais altos (avalanche). É uma opção, não uma recomendação.</span>
      </label>
      <label className="flex min-h-11 items-start gap-2">
        <input type="radio" name="surplus" checked={value === 'manual_order'} onChange={() => onChange('manual_order')} />
        <span>Na ordem de prioridade que você definiu para as dívidas.</span>
      </label>
    </fieldset>
  );
}
