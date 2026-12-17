import type { ArmazenamentoPrivilegiado } from '../../portas/armazenamento';
import type { RepositorioExpurgo } from '../../portas/repositorio-expurgo';

export interface DependenciasDoExpurgo {
  expurgo: RepositorioExpurgo;
  armazenamento: ArmazenamentoPrivilegiado;
}

/** Apaga o arquivo do bucket e só então preenche `apagado_em`. Falha no Storage deixa tudo para a próxima rodada. */
export async function expurgarArquivos(dep: DependenciasDoExpurgo, agora: Date): Promise<{ apagados: number }> {
  const vencidos = await dep.expurgo.vencidos(agora);
  if (vencidos.length === 0) return { apagados: 0 };
  await dep.armazenamento.apagar(vencidos.map((d) => d.caminho));
  await dep.expurgo.marcarApagados(vencidos.map((d) => d.id), agora);
  return { apagados: vencidos.length };
}

/** Rotina diária: arquivos vencidos (Storage + `apagado_em`) e a retenção das tabelas. */
export async function rodarExpurgoDiario(dep: DependenciasDoExpurgo, agora: Date): Promise<{ apagados: number; registros: Record<string, number> }> {
  const { apagados } = await expurgarArquivos(dep, agora);
  return { apagados, registros: await dep.expurgo.expurgarRegistros() };
}
