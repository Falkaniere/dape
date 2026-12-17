import { OndeEstaODinheiro } from '@/componentes/reserva/onde-esta-o-dinheiro';
import { obterReserva } from '@/server/casos-de-uso/obter-reserva';
import { carregarDadosDoUsuario } from '@/server/sessao/dados-do-usuario';
import { formatarBR } from '@dape/core';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { snapshot, hoje } = await carregarDadosDoUsuario();
  const reserva = obterReserva(snapshot, hoje);
  return (
    <main className="flex flex-col gap-6 p-6">
      <h1 className="font-titulo text-2xl font-bold">Reserva</h1>
      <p className="font-titulo text-xl">Primeiro o chão, depois a reserva</p>
      {reserva.metas.length > 0 && (
        <ul aria-label="Metas de reserva" className="flex flex-col gap-2">
          {reserva.metas.map((m) => (
            <li key={m.meses}>{m.meses} {m.meses === 1 ? 'mês' : 'meses'} de contas: {formatarBR(m.valor)}{m.atingida ? ' (já tem)' : ''}</li>
          ))}
        </ul>
      )}
      <OndeEstaODinheiro reserva={reserva} />
    </main>
  );
}
