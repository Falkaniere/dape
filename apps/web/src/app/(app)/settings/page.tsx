import { DeleteProfile } from '@/components/settings/delete-profile';
import { readContent } from '@/server/content/read-content';
import { requireSession } from '@/server/session/user-data';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '@/components/styles';

export const dynamic = 'force-dynamic';

const SUMMARY = 'flex min-h-11 cursor-pointer items-center py-2 font-bold';
const TEXT_LONGO = 'pb-3 text-[15px] leading-[1.5] whitespace-pre-line';

export default async function Page() {
  const claims = await requireSession();
  return (
    <main className="flex-1 bg-mist pb-[72px] lg:pb-0">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 pt-14 pb-8 lg:pt-8">
        <h1 className="m-0 font-heading text-[26px] font-bold">Ajustes</h1>
        <section aria-labelledby="title-data" className={CARD}>
          <h2 id="title-data" className={TITLE_SECAO}>Seus dados</h2>
          <p className="m-0 leading-[1.4]">Baixe tudo o que o dápé guarda sobre você.</p>
          <div className="flex flex-wrap gap-2">
            <a className={BUTTON_CONTORNO} href="/api/conta/exportar?formato=json" download>Baixar tudo (JSON)</a>
            <a className={BUTTON_CONTORNO} href="/api/conta/exportar?formato=csv" download>Baixar lançamentos (CSV)</a>
          </div>
        </section>
        <section aria-labelledby="title-texts" className={CARD}>
          <h2 id="title-texts" className={TITLE_SECAO}>Privacidade e termos</h2>
          <details className="border-t border-line-light"><summary className={SUMMARY}>Política de privacidade</summary><div className={TEXT_LONGO}>{readContent('privacy')}</div></details>
          <details className="border-t border-line-light"><summary className={SUMMARY}>Termos de uso</summary><div className={TEXT_LONGO}>{readContent('terms')}</div></details>
        </section>
        {claims.email ? <DeleteProfile email={claims.email} /> : <p>Sua conta não tem e-mail cadastrado; fale com o suporte para excluí-la.</p>}
      </div>
    </main>
  );
}
