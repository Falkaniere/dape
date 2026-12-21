import { DeleteAccount } from '@/components/settings/delete-account';
import { parseContent } from '@/server/content/parse-content';
import { requireSession } from '@/server/session/user-data';
import { BUTTON_OUTLINE, Card, TITLE_SECTION } from '@/components/styles';

export const dynamic = 'force-dynamic';

const Summary = 'flex min-h-11 cursor-pointer items-center py-2 font-bold';
const TEXT_LONG = 'pb-3 text-[15px] leading-[1.5] whitespace-pre-line';

export default async function Page() {
  const claims = await requireSession();
  return (
    <main className="flex-1 bg-mist pb-[72px] lg:pb-0">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 pt-14 pb-8 lg:pt-8">
        <h1 className="m-0 font-title text-[26px] font-bold">Ajustes</h1>
        <section aria-labelledby="title-data" className={Card}>
          <h2 id="title-data" className={TITLE_SECTION}>Seus dados</h2>
          <p className="m-0 leading-[1.4]">Baixe tudo o que o dápé guarda sobre você.</p>
          <div className="flex flex-wrap gap-2">
            <a className={BUTTON_OUTLINE} href="/api/account/export?format=json" download>Baixar tudo (JSON)</a>
            <a className={BUTTON_OUTLINE} href="/api/account/export?format=csv" download>Baixar lançamentos (CSV)</a>
          </div>
        </section>
        <section aria-labelledby="title-text" className={Card}>
          <h2 id="title-text" className={TITLE_SECTION}>Privacidade e termos</h2>
          <details className="border-t border-line-clara"><summary className={Summary}>Política de privacidade</summary><div className={TEXT_LONG}>{parseContent('privacy')}</div></details>
          <details className="border-t border-line-clara"><summary className={Summary}>Termos de uso</summary><div className={TEXT_LONG}>{parseContent('terms')}</div></details>
        </section>
        {claims.email ? <DeleteAccount email={claims.email} /> : <p>Sua conta não tem e-mail cadastrado; fale com o suporte para excluí-la.</p>}
      </div>
    </main>
  );
}
