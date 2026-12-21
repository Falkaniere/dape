import { OndeEstaODinheiro } from '@/componentes/reserva/onde-esta-o-dinheiro';
import { PiramideReserva } from '@/componentes/reserva/piramide-reserva';
import { obterReserva } from '@/server/casos-de-uso/obter-reserva';
import { carregarDadosDoUsuario } from '@/server/sessao/dados-do-usuario';

export const dynamic = 'force-dynamic';

/** Reserva (docs/telas/Reserva.dc.html): céu com as camadas da reserva e o painel ameixa de onde o dinheiro está. */
export default async function Page() {
  const { snapshot, hoje } = await carregarDadosDoUsuario();
  const reserva = obterReserva(snapshot, hoje);
  return (
    <main className="flex flex-1 flex-col bg-ameixa pb-[72px] lg:pb-0">
      <div className="flex flex-col bg-ceu">
        <header className="mx-auto flex w-full max-w-[390px] flex-col gap-2 px-6 pt-14 lg:pt-6">
          <h1 className="m-0 font-titulo text-[32px] leading-[1.06] font-extrabold">Primeiro o chão, depois a reserva</h1>
          <p className="text-base leading-[1.4]">
            Cada camada cobre um mês das suas contas fixas. Primeiro você chega no chão; depois, a sobra pode vir para cá.
          </p>
        </header>
        {reserva.metas.length > 0 ? (
          <div className="mt-4 flex items-end">
            {/* Em telas largas, os blocos laterais continuam o chão sob as camadas. */}
            <div className="h-[26px] flex-1 bg-ameixa" />
            <div className="w-full max-w-[390px] flex-none"><PiramideReserva metas={reserva.metas} /></div>
            <div className="h-[26px] flex-1 bg-ameixa" />
          </div>
        ) : <div className="h-6" />}
      </div>
      <div className="-mt-px flex flex-1 flex-col bg-ameixa text-white">
        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col px-6 pt-5 pb-8">
          <OndeEstaODinheiro reserva={reserva} />
        </div>
      </div>
    </main>
  );
}
