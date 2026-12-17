import type { ClaimsUsuario, ExecutorTransacional } from '../../portas/executor-transacional';
import type { LinhaDeLancamentoParaCsv, RepositorioExportacao } from '../../portas/repositorio-exportacao';
import type { Relogio } from '../../portas/relogio';

export interface DependenciasDaExportacao {
  executor: ExecutorTransacional;
  exportacao: RepositorioExportacao;
  relogio: Pick<Relogio, 'agora'>;
}

/** JSON com todas as tabelas do usuário, gerado aos pedaços (uma tabela por vez) e sem gravar arquivo. */
export async function* exportarJson(dep: DependenciasDaExportacao, claims: ClaimsUsuario): AsyncGenerator<string> {
  const tabelas = await dep.executor.comTransacaoDoUsuario(claims, (tx) => dep.exportacao.tabelasDoUsuario(tx));
  yield `{"exportado_em":${JSON.stringify(dep.relogio.agora().toISOString())},"tabelas":{`;
  let primeira = true;
  for (const tabela of tabelas) {
    const linhas = await dep.executor.comTransacaoDoUsuario(claims, (tx) => dep.exportacao.linhas(tx, tabela));
    yield `${primeira ? '' : ','}${JSON.stringify(tabela)}:${JSON.stringify(linhas)}`;
    primeira = false;
  }
  yield '}}';
}

const COLUNAS_DO_CSV = ['id', 'tipo', 'data', 'descricao', 'categoria', 'valor_centavos', 'valor_total_centavos', 'parcelas', 'origem', 'desfeito_em'] as const;

/** Célula de CSV segura: aspas escapadas e fórmulas de planilha ("=", "+", "-", "@") neutralizadas. */
export function celulaCsv(valor: string | number | null): string {
  if (valor === null) return '';
  let texto = String(valor);
  if (/^[=+\-@\t\r]/.test(texto) && typeof valor === 'string') texto = `'${texto}`;
  return /[",\n\r;]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}

export function linhaCsv(l: LinhaDeLancamentoParaCsv): string {
  return COLUNAS_DO_CSV.map((c) => celulaCsv(l[c])).join(',');
}

export async function* exportarCsvDeLancamentos(dep: DependenciasDaExportacao, claims: ClaimsUsuario): AsyncGenerator<string> {
  const lancamentos = await dep.executor.comTransacaoDoUsuario(claims, (tx) => dep.exportacao.lancamentosParaCsv(tx));
  yield `${COLUNAS_DO_CSV.join(',')}\n`;
  for (const l of lancamentos) yield `${linhaCsv(l)}\n`;
}
