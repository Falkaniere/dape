import { redirect } from 'next/navigation';
import { StatementImport } from '@/components/first-run/statement-import';
import { PageHeader } from '@/components/page-header';
import { chatDependencies } from '@/server/chat-composition';
import { readContent } from '@/server/content/read-content';
import { batchReadDependencies } from '@/server/documents-composition';
import { loadNoCard, loadUserData, requireSession } from '@/server/session/user-data';
import { TERMS_VERSION, verifyConsent } from '@/server/use-cases/ai/usage-control';
import { pendingBatch } from '@/server/use-cases/documents/pending-batch';
import { afterStatement, getFirstRun, needsFirstRun } from '@/server/use-cases/first-run/get-first-run';
import { Consent } from '../../(app)/chat/consent';

export const dynamic = 'force-dynamic';

const NEXT = {
  steps: { href: '/first-run', label: 'Continuar' },
  now: { href: '/now?welcome=1', label: 'Ver como estou agora' },
};

/** Way of filling the card step: the latest card statement. Needs an account, which the card is paid from. */
export default async function Page() {
  const claims = await requireSession();
  const { snapshot, today } = await loadUserData();
  if (needsFirstRun(snapshot)) redirect('/first-run');
  const { chat } = chatDependencies();
  const consented = await chat.executor.withUserDbTransaction(claims, (tx) => verifyConsent(chat.usage, tx));
  const pending = consented ? await pendingBatch(batchReadDependencies(), claims) : null;
  const next = NEXT[afterStatement(getFirstRun(snapshot, today, { noCard: await loadNoCard() }))];
  return (
    <main className="flex min-h-dvh flex-col bg-mist text-plum">
      <div className="mx-auto w-full max-w-[480px]"><PageHeader title="Sua última fatura" back={{ href: '/first-run?step=card', label: 'Voltar para o cartão' }} /></div>
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col gap-5 px-5 pt-3 pb-8">
        <p className="m-0 text-base leading-[1.4]">Ela traz o cartão, o valor a pagar e as parcelas que ainda faltam. É opcional.</p>
        {consented ? (
          <StatementImport today={today} accounts={snapshot.accounts.map(({ id, name }) => ({ id, name }))} cards={snapshot.cards.map(({ id, name }) => ({ id, name }))} pending={pending} next={next} />
        ) : (
          <Consent terms={readContent('ai-terms-v1')} version={TERMS_VERSION} />
        )}
      </div>
    </main>
  );
}
