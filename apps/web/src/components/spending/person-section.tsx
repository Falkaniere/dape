import type { Spending, SpendingPerson } from '@/server/use-cases/spending/get-spending';
import { dayAndMonth } from '../day-wording';
import { shortBrl } from '../money';
import { BUTTON_TEXT } from '../styles';

const HATCHED = 'bg-[repeating-linear-gradient(135deg,var(--color-plum)_0_2px,#fff_2px_5px)]';

function explanation({ amount }: SpendingPerson, basis: Spending['basis']): string {
  if (amount === null) return basis === 'month' ? 'De compras de outros meses. Não é gasto seu.' : 'De compras que não estão nesta fatura. Não é gasto seu.';
  return basis === 'month' ? 'Saiu da sua conta, mas não é gasto seu. Fica fora das categorias.' : 'Você deve ao banco, mas não é gasto seu. Fica fora das categorias.';
}

/** Someone else's purchases: owed to the bank, never the user's spending, so always on a line of their own. */
export function PersonSection({ person, basis, onPayback, onUndoPayment }: { person: SpendingPerson; basis: Spending['basis']; onPayback: () => void; onUndoPayment: (id: string) => void }) {
  return (
    <section className="flex gap-3 border-t-2 border-plum py-4">
      <span aria-hidden="true" className={`mt-1 size-4 flex-none rounded-[3px] border-2 border-plum ${HATCHED}`} />
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="m-0 text-[17px] font-bold break-words">{person.amount === null ? `${person.nickname} te deve: ${shortBrl(person.left)}` : `De ${person.nickname}: ${shortBrl(person.amount)}`}</h2>
        <p className="m-0 text-base leading-[1.45]">{explanation(person, basis)}</p>
        {person.amount !== null && person.left !== person.amount && <p className="m-0 text-base">{person.left === 0 ? 'Não falta devolver nada.' : `Ainda falta devolver ${shortBrl(person.left)}.`}</p>}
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
