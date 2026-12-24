import { formatBrl, monthInWords } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';
import type { SimulationComparison } from '@/server/ai/tools/definitions';

const exit = (month: ReferenceMonth | null) => (month === null ? 'sem mês de saída' : monthInWords(month));

/** Before and after a simulated purchase (docs/screens/chat.dc.html). Every number comes from the core, not from the AI text. */
export function SimulationCard({ simulation: { exitBefore, exitAfter, shortfall } }: { simulation: SimulationComparison }) {
  const worse = exitBefore !== null && (exitAfter === null || exitAfter > exitBefore);
  return (
    <dl aria-label="Comparação da simulação" className="m-0 grid w-[300px] max-w-full grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 rounded-[10px] bg-white px-4 py-3 text-base leading-[1.4] text-plum">
      <dt>Sem a compra</dt>
      <dd className="m-0 font-bold">{exit(exitBefore)}</dd>
      <dt>Com a compra</dt>
      <dd className={`m-0 font-bold ${worse ? 'text-alert' : ''}`}>{exit(exitAfter)}</dd>
      {shortfall !== null && (
        <>
          <dt>Falta em {monthInWords(shortfall.referenceMonth)}</dt>
          <dd className="m-0">
            <span className="font-bold whitespace-nowrap">{formatBrl(shortfall.amount)}</span>
            {shortfall.amountBefore > 0 && <span className="block text-[14px] whitespace-nowrap"> em vez de {formatBrl(shortfall.amountBefore)}</span>}
          </dd>
        </>
      )}
    </dl>
  );
}
