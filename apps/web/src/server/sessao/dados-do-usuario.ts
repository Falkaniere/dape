import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { DataCivil, Snapshot } from '@dape/core';
import { obterUsuarioDaRequisicao } from '../casos-de-uso/obter-usuario-da-requisicao';
import { dependenciasDoPortaoDePropostas } from '../composicao';
import type { ClaimsUsuario } from '../portas/executor-transacional';

/** Para páginas (server components): claims da sessão verificada, ou redireciona para /entrar. */
export async function exigirSessao(): Promise<ClaimsUsuario> {
  const dep = dependenciasDoPortaoDePropostas();
  const jar = await cookies();
  const cab = await headers();
  const claims = await obterUsuarioDaRequisicao(
    { authorization: cab.get('authorization'), cookies: Object.fromEntries(jar.getAll().map((c) => [c.name, c.value])) },
    dep.verificador,
  );
  if (claims === null) redirect('/entrar');
  return claims;
}

export async function carregarDadosDoUsuario(): Promise<{ snapshot: Snapshot; hoje: DataCivil; versaoDados: number }> {
  const claims = await exigirSessao();
  const dep = dependenciasDoPortaoDePropostas();
  const { snapshot, versaoDados } = await dep.executor.comTransacaoDoUsuario(claims, (tx) => dep.snapshot.carregar(tx));
  return { snapshot, hoje: dep.relogio.hoje(), versaoDados };
}
