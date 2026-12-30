import { purchaseNotes, purchaseRows, purchaseVerdict } from './purchase-wording';
import type { PurchaseSimulation } from './purchase-wording';

const HEAD = 'border-b border-line py-2.5 pr-2 text-left align-bottom font-bold last:pr-0';
const CELL = 'border-b border-line py-3 pr-2 text-left align-top font-normal last:pr-0';

/** Ways of buying side by side (docs/redesign/screens/07-chat-purchase.png). Every number comes from the core, not from the AI. */
export function PurchaseCard({ simulation }: { simulation: PurchaseSimulation }) {
  const { verdict, context } = purchaseVerdict(simulation);
  return (
    <section aria-label="Comparação da compra" className="w-full rounded-[4px_20px_20px_20px] border border-line bg-white px-3.5 py-3.5 text-plum">
      <p className="m-0 text-base leading-[1.45]"><strong>{verdict}</strong> {context}</p>
      <table className="mt-1 w-full table-fixed border-collapse text-[14px] leading-[1.35]">
        <thead><tr><th scope="col" className={`${HEAD} w-[39%]`}>Como</th><th scope="col" className={`${HEAD} w-[34%]`}>Pior mês</th><th scope="col" className={HEAD}>Volta ao azul</th></tr></thead>
        <tbody>
          {purchaseRows(simulation).map(({ how, note, worst, back, later }) => (
            <tr key={how} className="last:*:border-plum">
              <th scope="row" className={CELL}>{how}{note !== null && <>{' '}<span className="block text-muted">{note}</span></>}</th>
              <td className={`${CELL} break-words`}>
                {worst.months}{worst.amount !== null && <>,{' '}<strong className={`block ${worst.negative ? 'text-alert' : ''}`}>{worst.amount}</strong></>}
              </td>
              <td className={`${CELL} break-words`}>{later ? <strong>{back}</strong> : back}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {purchaseNotes(simulation).map(({ label, text }) => <p key={label} className="m-0 pt-2.5 text-[14px] leading-[1.4]"><strong>{label}:</strong> {text}</p>)}
    </section>
  );
}
