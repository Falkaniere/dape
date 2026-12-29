import { MoneyPanel } from '@/components/money-screen/money-panel';
import { loadUserData } from '@/server/session/user-data';
import { getMoney } from '@/server/use-cases/get-money';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { snapshot, today } = await loadUserData();
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:pb-0">
      <MoneyPanel money={getMoney(snapshot, today)} today={today} />
    </main>
  );
}
