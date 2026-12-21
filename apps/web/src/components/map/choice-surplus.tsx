export type SurplusStrategy = 'avalanche' | 'manual_order';

/** The surplus strategy is a user OPTION; the app does not recommend one. */
export function ChoiceSurplus({ value, toChange }: { value: SurplusStrategy; toChange: (e: SurplusStrategy) => void }) {
  return (
    <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
      <legend className="mb-1 text-[17px] font-bold">Para onde vai a sobra do mês?</legend>
      <label className="flex min-h-11 items-start gap-3 py-1 text-base leading-[1.35]">
        <input className="mt-0.5 size-5 flex-none accent-highlight" type="radio" name="surplus" checked={value === 'avalanche'} onChange={() => toChange('avalanche')} />
        <span>Primeiro a dívida com juros mais altos (avalanche). É uma opção, não uma recomendação.</span>
      </label>
      <label className="flex min-h-11 items-start gap-3 py-1 text-base leading-[1.35]">
        <input className="mt-0.5 size-5 flex-none accent-highlight" type="radio" name="surplus" checked={value === 'manual_order'} onChange={() => toChange('manual_order')} />
        <span>Na ordem de prioridade que você definiu para as dívidas.</span>
      </label>
    </fieldset>
  );
}
