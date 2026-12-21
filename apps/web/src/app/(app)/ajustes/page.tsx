import { ExcluirConta } from '@/componentes/ajustes/excluir-conta';
import { lerConteudo } from '@/server/conteudo/ler-conteudo';
import { exigirSessao } from '@/server/sessao/dados-do-usuario';
import { BOTAO_CONTORNO, CARTAO, TITULO_SECAO } from '@/componentes/estilos';

export const dynamic = 'force-dynamic';

const RESUMO = 'flex min-h-11 cursor-pointer items-center py-2 font-bold';
const TEXTO_LONGO = 'pb-3 text-[15px] leading-[1.5] whitespace-pre-line';

export default async function Page() {
  const claims = await exigirSessao();
  return (
    <main className="flex-1 bg-nevoa pb-[72px] lg:pb-0">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 pt-14 pb-8 lg:pt-8">
        <h1 className="m-0 font-titulo text-[26px] font-bold">Ajustes</h1>
        <section aria-labelledby="titulo-dados" className={CARTAO}>
          <h2 id="titulo-dados" className={TITULO_SECAO}>Seus dados</h2>
          <p className="m-0 leading-[1.4]">Baixe tudo o que o dápé guarda sobre você.</p>
          <div className="flex flex-wrap gap-2">
            <a className={BOTAO_CONTORNO} href="/api/conta/exportar?formato=json" download>Baixar tudo (JSON)</a>
            <a className={BOTAO_CONTORNO} href="/api/conta/exportar?formato=csv" download>Baixar lançamentos (CSV)</a>
          </div>
        </section>
        <section aria-labelledby="titulo-textos" className={CARTAO}>
          <h2 id="titulo-textos" className={TITULO_SECAO}>Privacidade e termos</h2>
          <details className="border-t border-linha-clara"><summary className={RESUMO}>Política de privacidade</summary><div className={TEXTO_LONGO}>{lerConteudo('privacidade')}</div></details>
          <details className="border-t border-linha-clara"><summary className={RESUMO}>Termos de uso</summary><div className={TEXTO_LONGO}>{lerConteudo('termos')}</div></details>
        </section>
        {claims.email ? <ExcluirConta email={claims.email} /> : <p>Sua conta não tem e-mail cadastrado; fale com o suporte para excluí-la.</p>}
      </div>
    </main>
  );
}
