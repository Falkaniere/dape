import { ExcluirConta } from '@/componentes/ajustes/excluir-conta';
import { lerConteudo } from '@/server/conteudo/ler-conteudo';
import { exigirSessao } from '@/server/sessao/dados-do-usuario';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const claims = await exigirSessao();
  return (
    <main className="flex flex-col gap-8 p-6">
      <h1 className="font-titulo text-2xl font-bold">Ajustes</h1>
      <section aria-labelledby="titulo-dados" className="flex flex-col gap-2">
        <h2 id="titulo-dados" className="font-titulo text-xl font-bold">Seus dados</h2>
        <p>Baixe tudo o que o dápé guarda sobre você.</p>
        <a className="inline-flex min-h-11 items-center font-bold underline" href="/api/conta/exportar?formato=json" download>Baixar tudo (JSON)</a>
        <a className="inline-flex min-h-11 items-center font-bold underline" href="/api/conta/exportar?formato=csv" download>Baixar lançamentos (CSV)</a>
      </section>
      <section aria-labelledby="titulo-textos" className="flex flex-col gap-2">
        <h2 id="titulo-textos" className="font-titulo text-xl font-bold">Privacidade e termos</h2>
        <details><summary className="min-h-11 cursor-pointer py-2 font-bold">Política de privacidade</summary><div className="whitespace-pre-line">{lerConteudo('privacidade')}</div></details>
        <details><summary className="min-h-11 cursor-pointer py-2 font-bold">Termos de uso</summary><div className="whitespace-pre-line">{lerConteudo('termos')}</div></details>
      </section>
      {claims.email ? <ExcluirConta email={claims.email} /> : <p>Sua conta não tem e-mail cadastrado; fale com o suporte para excluí-la.</p>}
    </main>
  );
}
