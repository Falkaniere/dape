import { notFound } from 'next/navigation';
import { InvitesPanel } from '@/components/invites/invites-panel';
import { loadWaitlist } from '@/server/session/load-invites';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const entries = await loadWaitlist();
  if (entries === null) notFound();
  return (
    <main className="flex-1 bg-mist pb-[72px] lg:pb-0">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 pt-3 pb-8 lg:pt-8">
        <InvitesPanel entries={entries} />
      </div>
    </main>
  );
}
