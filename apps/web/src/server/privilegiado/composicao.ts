import { criarConexao } from '../adaptadores/db/conexao';
import type { DependenciasDoExpurgo } from '../casos-de-uso/documentos/expurgar-arquivos';
import { ArmazenamentoServiceRole } from './armazenamento-service-role';
import { lerConfiguracaoServiceRole } from './cliente-service-role';
import { RepositorioExpurgoSql } from './repositorio-expurgo-sql';

let unicas: DependenciasDoExpurgo | undefined;

/** Composição do expurgo (única, preguiçosa). A chave de serviço só é lida aqui. */
export function dependenciasDoExpurgo(): DependenciasDoExpurgo {
  if (unicas) return unicas;
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL não definida');
  unicas = { expurgo: new RepositorioExpurgoSql(criarConexao(url, 2)), armazenamento: new ArmazenamentoServiceRole(lerConfiguracaoServiceRole()) };
  return unicas;
}
