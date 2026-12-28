import { redirect } from 'next/navigation';
import { OutlookPanel } from '@/components/outlook/outlook-panel';
import { loadUserData } from '@/server/session/user-data';
import { needsFirstRun } from '@/server/use-cases/first-run/get-first-run';
import { getOutlook } from '@/server/use-cases/get-outlook';
import { getMonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { snapshot, today } = await loadUserData();
  if (needsFirstRun(snapshot)) redirect('/first-run');
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:pb-0">
      <OutlookPanel outlook={getOutlook(snapshot, today)} settlement={getMonthSettlement(snapshot, today)} />
    </main>
  );
}
