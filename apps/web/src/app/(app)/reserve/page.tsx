import { WhereIsTheMoney } from '@/components/reserve/where-is-the-money';
import { getReserve } from '@/server/use-cases/get-reserve';
import { loadUserData } from '@/server/session/user-data';
import { formatBrl } from '@dape/core';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { snapshot, today } = await loadUserData();
  const reserve = getReserve(snapshot, today);
  return (
    <main className="flex flex-col gap-6 p-6">
      <h1 className="font-titulo text-2xl font-bold">Reserva</h1>
      <p className="font-titulo text-xl">Primeiro o chão, depois a reserva</p>
      {reserve.metas.length > 0 && (
        <ul aria-label="Metas de reserva" className="flex flex-col gap-2">
          {reserve.metas.map((m) => (
            <li key={m.months}>{m.months} {m.months === 1 ? 'mês' : 'months'} de contas: {formatBrl(m.amount)}{m.reached ? ' (já tem)' : ''}</li>
          ))}
        </ul>
      )}
      <WhereIsTheMoney reserve={reserve} />
    </main>
  );
}
