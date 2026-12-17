import { VerificadorDeCodigoSupabase } from '../adaptadores/sessao/verificador-codigo-supabase';
import type { DependenciasDaExclusao } from '../casos-de-uso/conta/excluir-conta';
import { criarLogger } from '../infra/logger-allowlist';
import { ArmazenamentoServiceRole } from './armazenamento-service-role';
import { lerConfiguracaoServiceRole } from './cliente-service-role';
import { ExclusaoDeUsuarioSupabase } from './exclusao-de-usuario-supabase';

let unicas: DependenciasDaExclusao | undefined;

/** Composição da exclusão de conta (única, preguiçosa). Junto do expurgo, é o único consumidor do service_role. */
export function dependenciasDaExclusao(): DependenciasDaExclusao {
  if (unicas) return unicas;
  const config = lerConfiguracaoServiceRole();
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const chavePublica = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !chavePublica) throw new Error('Supabase público não configurado.');
  unicas = {
    codigos: new VerificadorDeCodigoSupabase(url, chavePublica),
    armazenamento: new ArmazenamentoServiceRole(config),
    usuarios: new ExclusaoDeUsuarioSupabase(config),
    logger: criarLogger(),
  };
  return unicas;
}
