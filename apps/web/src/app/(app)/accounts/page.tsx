import { BillsPanel } from '@/components/bills/bills-panel';
import { loadUserData } from '@/server/session/user-data';
import { getBills } from '@/server/use-cases/bills/get-bills';
import { paymentMethodsOf } from '@/server/use-cases/payment-methods';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { snapshot, today } = await loadUserData();
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:pb-0">
      <BillsPanel bills={getBills(snapshot, today)} today={today} paymentMethods={paymentMethodsOf(snapshot)} />
    </main>
  );
}
