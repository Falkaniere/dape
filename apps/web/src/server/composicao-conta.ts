import { RepositorioExportacaoSql } from './adaptadores/db/repositorio-exportacao-sql';
import type { DependenciasDaExportacao } from './casos-de-uso/conta/exportar-dados';
import { dependenciasDoPortao } from './composicao';
import type { VerificadorSessao } from './portas/verificador-sessao';

let unicas: (DependenciasDaExportacao & { verificador: VerificadorSessao }) | undefined;

export function dependenciasDaExportacao(): DependenciasDaExportacao & { verificador: VerificadorSessao } {
  if (unicas) return unicas;
  const base = dependenciasDoPortao();
  unicas = { executor: base.executor, exportacao: new RepositorioExportacaoSql(), relogio: base.relogio, verificador: base.verificador };
  return unicas;
}
