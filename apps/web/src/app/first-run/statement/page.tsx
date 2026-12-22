import { redirect } from 'next/navigation';
import { StatementImport } from '@/components/first-run/statement-import';
import { chatDependencies } from '@/server/chat-composition';
import { readContent } from '@/server/content/read-content';
import { batchReadDependencies } from '@/server/documents-composition';
import { loadUserData, requireSession } from '@/server/session/user-data';
import { TERMS_VERSION, verifyConsent } from '@/server/use-cases/ai/usage-control';
import { pendingBatch } from '@/server/use-cases/documents/pending-batch';
import { needsFirstRun } from '@/server/use-cases/first-run/get-first-run';
import { Consent } from '../../(app)/chat/consent';

export const dynamic = 'force-dynamic';

/** Optional step after the guided ones: the latest card statement. Needs an account, which the card is paid from. */
export default async function Page() {
  const claims = await requireSession();
  const { snapshot, today } = await loadUserData();
  if (needsFirstRun(snapshot)) redirect('/first-run');
  const { chat } = chatDependencies();
  const consented = await chat.executor.withUserDbTransaction(claims, (tx) => verifyConsent(chat.usage, tx));
  const pending = consented ? await pendingBatch(batchReadDependencies(), claims) : null;
  return (
    <main className="flex min-h-dvh flex-col bg-sky text-plum">
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-5 px-6 pt-14 pb-8">
        <h1 className="m-0 font-heading text-[26px] font-bold">Sua última fatura</h1>
        <p className="m-0 text-base leading-[1.4]">Ela traz o cartão, o valor a pagar e as parcelas que ainda faltam. É opcional.</p>
        {consented ? (
          <StatementImport today={today} accounts={snapshot.accounts.map(({ id, name }) => ({ id, name }))} cards={snapshot.cards.map(({ id, name }) => ({ id, name }))} pending={pending} />
        ) : (
          <Consent terms={readContent('ai-terms-v1')} version={TERMS_VERSION} />
        )}
      </div>
    </main>
  );
}
