export type EstrategiaDaSobra = 'avalanche' | 'ordem_manual';

/** A estratégia da sobra é uma OPÇÃO do usuário; o app não recomenda. */
export function EscolhaSobra({ valor, aoMudar }: { valor: EstrategiaDaSobra; aoMudar: (e: EstrategiaDaSobra) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-bold">Para onde vai a sobra do mês?</legend>
      <label className="flex min-h-11 items-start gap-2">
        <input type="radio" name="sobra" checked={valor === 'avalanche'} onChange={() => aoMudar('avalanche')} />
        <span>Primeiro a dívida com juros mais altos (avalanche). É uma opção, não uma recomendação.</span>
      </label>
      <label className="flex min-h-11 items-start gap-2">
        <input type="radio" name="sobra" checked={valor === 'ordem_manual'} onChange={() => aoMudar('ordem_manual')} />
        <span>Na ordem de prioridade que você definiu para as dívidas.</span>
      </label>
    </fieldset>
  );
}
