import type { Reserve } from '@/server/use-cases/get-reserve';
import { shortBrl } from '../money';
import { BUTTON_CONTORNO } from '../styles';

const LockIcon = () => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-none">
    <path d="M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

function Amount({ reserve: { accounts, saved, goal } }: { reserve: Reserve }) {
  const goalText = goal === null ? '' : ` A meta é ${shortBrl(goal)}.`;
  if (accounts.length === 0) return <p className="m-0">Você ainda não tem uma reserva aqui. Para acompanhar, adicione uma conta do tipo Reserva.{goalText}</p>;
  if (saved === null) return <p className="m-0">Falta informar o saldo da reserva.{goalText}</p>;
  if (goal === null) return <p className="m-0 text-lg"><strong className={saved < 0 ? 'text-alert' : ''}>{shortBrl(saved)}</strong></p>;
  const filled = Math.min(100, Math.max(0, (saved / goal) * 100));
  return (
    <>
      <p className="m-0 text-lg"><strong className={saved < 0 ? 'text-alert' : ''}>{shortBrl(saved)}</strong> de {shortBrl(goal)}</p>
      <div aria-hidden="true" className="h-3 overflow-hidden rounded-full border border-green bg-white"><div data-fill className="h-full bg-green" style={{ width: `${filled}%` }} /></div>
    </>
  );
}

/** The money kept aside, always apart from the balance (docs/redesign/screens/09-your-money.png). */
export function ReserveCard({ reserve, onMove }: { reserve: Reserve; onMove?: (() => void) | undefined }) {
  const { accounts, goal } = reserve;
  return (
    <section aria-labelledby="reserve-title" className="flex flex-col gap-2 rounded-2xl bg-sky p-[18px] text-base leading-[1.45]">
      <h2 id="reserve-title" className="m-0 flex items-center gap-2 font-heading text-[22px] leading-[1.2] font-bold"><LockIcon />Reserva</h2>
      <Amount reserve={reserve} />
      {accounts.length > 1 && (
        <ul className="m-0 list-none p-0">
          {accounts.map((a) => (
            <li key={a.id} className="flex justify-between gap-3 py-1"><span className="min-w-0 break-words">{a.name}</span>{' '}<span className="whitespace-nowrap">{a.balance === null ? 'Sem saldo informado' : shortBrl(a.balance)}</span></li>
          ))}
        </ul>
      )}
      <p className="m-0">{goal === null ? 'A meta aparece quando você cadastrar suas contas fixas.' : 'A meta é um mês de contas fixas.'} A reserva não entra na projeção: o app conta como se ela não existisse.</p>
      {onMove && <button type="button" className={`${BUTTON_CONTORNO} mt-1 min-h-12 !rounded-xl bg-white`} onClick={onMove}>Usar ou guardar dinheiro</button>}
    </section>
  );
}
