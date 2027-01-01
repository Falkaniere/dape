import { redirect } from 'next/navigation';
import { StatementsImport } from '@/components/documents/statements-import';
import { payersOf } from '@/components/first-run/payers';
import { PageHeader } from '@/components/page-header';
import { chatDependencies } from '@/server/chat-composition';
import { readContent } from '@/server/content/read-content';
import { batchReadDependencies } from '@/server/documents-composition';
import { loadSpendingData, requireSession } from '@/server/session/user-data';
import { TERMS_VERSION, verifyConsent } from '@/server/use-cases/ai/usage-control';
import { categoryOptionsOf } from '@/server/use-cases/category-options-of';
import { pendingStatements } from '@/server/use-cases/documents/pending-batch';
import { getFirstRun, needsFirstRun } from '@/server/use-cases/first-run/get-first-run';
import { Consent } from '../../chat/consent';

export const dynamic = 'force-dynamic';

/** The last 3 card statements at once: a better projection and the spending patterns. */
export default async function Page() {
  const claims = await requireSession();
  const { snapshot, ceilings, today } = await loadSpendingData();
  if (needsFirstRun(snapshot)) redirect('/first-run');
  const { chat } = chatDependencies();
  const consented = await chat.executor.withUserDbTransaction(claims, (tx) => verifyConsent(chat.usage, tx));
  const { accounts, cards } = getFirstRun(snapshot, today);
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[104px] lg:px-[max(0px,calc(50%-18rem))] lg:pb-8">
      <PageHeader title="Suas últimas faturas" back={{ href: '/chat', label: 'Voltar para a Conversa' }} />
      <div className="flex flex-col gap-4 px-5 pt-3">
        <p className="m-0 text-base leading-[1.4]">Com as 3 últimas faturas, a projeção usa o que você realmente gasta e o app mostra o seu padrão de gastos.</p>
        {consented ? (
          <StatementsImport accounts={payersOf(accounts)} cards={cards.map(({ id, label }) => ({ id, name: label }))} categories={categoryOptionsOf(snapshot, ceilings)} pending={await pendingStatements(batchReadDependencies(), claims)} />
        ) : (
          <Consent terms={readContent('ai-terms-v2')} version={TERMS_VERSION} />
        )}
      </div>
    </main>
  );
}
