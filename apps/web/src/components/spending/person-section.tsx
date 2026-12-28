import type { SpendingPerson } from '@/server/use-cases/spending/get-spending';
import { dayAndMonth } from '../day-wording';
import { shortBrl } from '../money';
import { BUTTON_TEXT } from '../styles';

const HATCHED = 'bg-[repeating-linear-gradient(135deg,var(--color-plum)_0_2px,#fff_2px_5px)]';

/** Someone else's purchases: owed to the bank, never the user's spending, so always on a line of their own. */
export function PersonSection({ person, onPayback, onUndoPayment }: { person: SpendingPerson; onPayback: () => void; onUndoPayment: (id: string) => void }) {
  return (
    <section className="flex gap-3 border-t-2 border-plum py-4">
      <span aria-hidden="true" className={`mt-1 size-4 flex-none rounded-[3px] border-2 border-plum ${HATCHED}`} />
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="m-0 text-[17px] font-bold break-words">De {person.nickname}: {shortBrl(person.amount)}</h2>
        <p className="m-0 text-base leading-[1.45]">Você deve ao banco, mas não é gasto seu. Fica fora das categorias.</p>
        {person.payments.map((p) => (
          <p key={p.id} className="m-0 flex flex-wrap items-center gap-x-3 text-base">
            Pagou {shortBrl(p.amount)} em {dayAndMonth(p.date)}.
            <button type="button" className={BUTTON_TEXT} aria-label={`Desfazer pagamento de ${shortBrl(p.amount)}`} onClick={() => onUndoPayment(p.id)}>Desfazer</button>
          </p>
        ))}
        {person.debts.length > 0 && <button type="button" className={BUTTON_TEXT} onClick={onPayback}>Anotar quando pagar</button>}
      </div>
    </section>
  );
}
