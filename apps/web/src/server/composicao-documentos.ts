import { RepositorioDocumentosSql } from './adaptadores/db/repositorio-documentos-sql';
import { ArmazenamentoSupabase } from './adaptadores/storage/armazenamento-supabase';
import type { DependenciasDoPortaoDeUpload } from './casos-de-uso/documentos/tratar-upload';
import { dependenciasDoPortao } from './composicao';

let unicas: DependenciasDoPortaoDeUpload | undefined;

export function dependenciasDoUpload(): DependenciasDoPortaoDeUpload {
  if (unicas) return unicas;
  const base = dependenciasDoPortao();
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const chavePublica = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !chavePublica) throw new Error('Supabase público não configurado (NEXT_PUBLIC_SUPABASE_URL e chave pública).');
  unicas = {
    verificador: base.verificador,
    upload: { executor: base.executor, documentos: new RepositorioDocumentosSql(), armazenamento: new ArmazenamentoSupabase(url, chavePublica), relogio: base.relogio, ids: base.ids },
  };
  return unicas;
}
