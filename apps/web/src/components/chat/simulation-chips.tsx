import type { PurchaseSimulation } from './purchase-wording';

const CHIP = 'min-h-11 rounded-full border border-field-border bg-white px-4 text-[15px] text-plum disabled:opacity-50';

interface Props {
  simulation: PurchaseSimulation;
  onSend: (text: string) => void;
  /** Leaves the beginning of a message for the user to finish. */
  onStart: (text: string) => void;
  disabled: boolean;
}

/** What people usually ask next. They write the message for the user: the AI gets nothing it would not get from typing. */
export function SimulationChips({ simulation, onSend, onStart, disabled }: Props) {
  const compared = simulation.comparison.options.find((o) => o.kind === 'installments')?.nInstallments;
  const other = compared === 5 ? 10 : 5;
  return (
    <div role="group" aria-label="Continuar a simulação" className="flex flex-wrap gap-2">
      <button type="button" className={CHIP} disabled={disabled} onClick={() => onSend(`E em ${other}x?`)}>Simular em {other}x</button>
      <button type="button" className={CHIP} disabled={disabled} onClick={() => onStart('E se custar ')}>Outro valor</button>
    </div>
  );
}
