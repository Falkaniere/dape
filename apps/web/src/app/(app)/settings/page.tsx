import Link from 'next/link';
import { RichText } from '@/components/rich-text';
import { AiConsent } from '@/components/settings/ai-consent';
import { DataExport } from '@/components/settings/data-export';
import { DeleteProfile } from '@/components/settings/delete-profile';
import { SignOut } from '@/components/settings/sign-out';
import { TOUR_HREF } from '@/components/tour/steps';
import { readContent } from '@/server/content/read-content';
import { loadAiConsent } from '@/server/session/load-ai-consent';
import { loadIsAdmin } from '@/server/session/load-invites';
import { requireSession } from '@/server/session/user-data';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '@/components/styles';

export const dynamic = 'force-dynamic';

const SUMMARY = 'flex min-h-11 cursor-pointer items-center py-2 font-bold';

export default async function Page() {
  const claims = await requireSession();
  const [consented, isAdmin] = await Promise.all([loadAiConsent(), loadIsAdmin()]);
  return (
    <main className="flex-1 bg-mist pb-[72px] lg:pb-0">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 pt-3 pb-8 lg:pt-8">
        <h1 className="m-0 font-heading text-[26px] font-bold">Ajustes</h1>
        {isAdmin && (
          <section aria-labelledby="title-invites" className={CARD}>
            <h2 id="title-invites" className={TITLE_SECAO}>Lista de espera</h2>
            <p className="m-0 leading-[1.4]">Veja quem quer entrar no dápé e libere o acesso. Só você vê esta parte.</p>
            <Link href="/invites" className={`${BUTTON_CONTORNO} self-start`}>Abrir a lista</Link>
          </section>
        )}
        <section aria-labelledby="title-tour-again" className={CARD}>
          <h2 id="title-tour-again" className={TITLE_SECAO}>Como usar o dápé</h2>
          <p className="m-0 leading-[1.4]">Um passeio rápido pelas telas, em menos de um minuto.</p>
          <Link href={TOUR_HREF} className={`${BUTTON_CONTORNO} self-start`}>Ver o tour</Link>
        </section>
        <AiConsent terms={readContent('ai-terms-v2')} consented={consented} />
        <DataExport />
        <section aria-labelledby="title-texts" className={CARD}>
          <h2 id="title-texts" className={TITLE_SECAO}>Privacidade e termos</h2>
          <details className="border-t border-line-light"><summary className={SUMMARY}>Política de privacidade</summary><div className="pb-3"><RichText text={readContent('privacy')} /></div></details>
          <details className="border-t border-line-light"><summary className={SUMMARY}>Termos de uso</summary><div className="pb-3"><RichText text={readContent('terms')} /></div></details>
        </section>
        <SignOut email={claims.email} />
        {claims.email ? <DeleteProfile email={claims.email} /> : <p>Sua conta não tem e-mail cadastrado; fale com o suporte para excluí-la.</p>}
      </div>
    </main>
  );
}
