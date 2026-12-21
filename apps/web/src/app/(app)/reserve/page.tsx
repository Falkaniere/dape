import { WhereThisMoney } from '@/components/reserve/where-this-money';
import { PyramidReserve } from '@/components/reserve/pyramid-reserve';
import { getReserve } from '@/server/use-cases/get-reserve';
import { userLoadData } from '@/server/session/user-data';

export const dynamic = 'force-dynamic';

/** Reserve (docs/telas/Reserva.dc.html): sky with the reserve layers and the plum panel showing where the money is. */
export default async function Page() {
  const { snapshot, today } = await userLoadData();
  const reserve = getReserve(snapshot, today);
  return (
    <main className="flex flex-1 flex-col bg-plum pb-[72px] lg:pb-0">
      <div className="flex flex-col bg-sky">
        <header className="mx-auto flex w-full max-w-[390px] flex-col gap-2 px-6 pt-14 lg:pt-6">
          <h1 className="m-0 font-title text-[32px] leading-[1.06] font-extrabold">Primeiro o chão, depois a reserva</h1>
          <p className="text-base leading-[1.4]">
            Cada camada cobre um mês das suas contas fixas. Primeiro você chega no chão; depois, a sobra pode vir para cá.
          </p>
        </header>
        {reserve.goals.length > 0 ? (
          <div className="mt-4 flex items-end">
            {/* Em telas largas, os blocos laterais continuam o chão sob as camadas. */}
            <div className="h-[26px] flex-1 bg-plum" />
            <div className="w-full max-w-[390px] flex-none"><PyramidReserve goals={reserve.goals} /></div>
            <div className="h-[26px] flex-1 bg-plum" />
          </div>
        ) : <div className="h-6" />}
      </div>
      <div className="-mt-px flex flex-1 flex-col bg-plum text-white">
        <div className="mx-auto flex w-full max-w-[390px] flex-1 flex-col px-6 pt-5 pb-8">
          <WhereThisMoney reserve={reserve} />
        </div>
      </div>
    </main>
  );
}
