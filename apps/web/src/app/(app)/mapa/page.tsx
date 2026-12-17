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
    <main className="flex flex-col gap-6 p-6">
      <h1 className="font-titulo text-2xl font-bold">Mapa</h1>
      <PainelDoMapa snapshot={snapshot} hoje={hoje} gastoDiarioInicial={prefs.gastoDiario} estrategiaInicial={prefs.estrategiaSobra} />
    </main>
  );
}
