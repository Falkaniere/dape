import { SubscriptionSection } from '@/components/settings/subscription-section';
import { loadPlanView } from '@/server/session/plan-status';
import { RichText } from '@/components/rich-text';
import { DataExport } from '@/components/settings/data-export';
import { DeleteProfile } from '@/components/settings/delete-profile';
import { readContent } from '@/server/content/read-content';
import { requireSession } from '@/server/session/user-data';
import { CARD, TITLE_SECAO } from '@/components/styles';

export const dynamic = 'force-dynamic';

const SUMMARY = 'flex min-h-11 cursor-pointer items-center py-2 font-bold';

export default async function Page() {
  const claims = await requireSession();
  const plan = await loadPlanView();
  return (
    <main className="flex-1 bg-mist pb-[72px] lg:pb-0">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 pt-14 pb-8 lg:pt-8">
        <h1 className="m-0 font-heading text-[26px] font-bold">Ajustes</h1>
        {plan && <SubscriptionSection view={plan} />}
        <DataExport />
        <section aria-labelledby="title-texts" className={CARD}>
          <h2 id="title-texts" className={TITLE_SECAO}>Privacidade e termos</h2>
          <details className="border-t border-line-light"><summary className={SUMMARY}>Política de privacidade</summary><div className="pb-3"><RichText text={readContent('privacy')} /></div></details>
          <details className="border-t border-line-light"><summary className={SUMMARY}>Termos de uso</summary><div className="pb-3"><RichText text={readContent('terms')} /></div></details>
        </section>
        {claims.email ? <DeleteProfile email={claims.email} /> : <p>Sua conta não tem e-mail cadastrado; fale com o suporte para excluí-la.</p>}
      </div>
    </main>
  );
}
