/**
 * ÚNICO ponto de leitura da chave service_role. Só `server/privilegiado/**`, a rota de expurgo e a de exclusão de conta
 * podem importar este diretório (regra de lint `no-restricted-imports`).
 */
export interface ConfiguracaoServiceRole {
  url: string;
  chave: string;
}

export function lerConfiguracaoServiceRole(env: Readonly<Record<string, string | undefined>> = process.env): ConfiguracaoServiceRole {
  const url = env['SUPABASE_URL'] ?? env['NEXT_PUBLIC_SUPABASE_URL'];
  const chave = env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !chave) throw new Error('Configuração de serviço ausente (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY).');
  return { url, chave };
}
