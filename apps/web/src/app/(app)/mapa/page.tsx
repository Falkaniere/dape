import { PainelDoMapa } from '@/componentes/mapa/painel-do-mapa';
import { dependenciasDoMapa } from '@/server/composicao';
import { carregarDadosDoUsuario, exigirSessao } from '@/server/sessao/dados-do-usuario';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const claims = await exigirSessao();
  const dep = dependenciasDoMapa();
  const [{ snapshot, hoje }, prefs] = await Promise.all([
    carregarDadosDoUsuario(),
    dep.executor.comTransacaoDoUsuario(claims, (tx) => dep.preferencias.carregar(tx)),
  ]);
  return (
    <main className="flex flex-1 flex-col bg-nevoa pb-[72px] lg:pb-0">
      <h1 className="sr-only">Mapa</h1>
      <PainelDoMapa snapshot={snapshot} hoje={hoje} gastoDiarioInicial={prefs.gastoDiario} estrategiaInicial={prefs.estrategiaSobra} />
    </main>
  );
}
