import { RepositorioDocumentosSql } from './adaptadores/db/repositorio-documentos-sql';
import { RepositorioLotesSql } from './adaptadores/db/repositorio-lotes-sql';
import { ArmazenamentoSupabase } from './adaptadores/storage/armazenamento-supabase';
import type { DependenciasDoPortaoDeDocumentos } from './casos-de-uso/documentos/portao-documentos';
import type { DependenciasDoPortaoDeUpload } from './casos-de-uso/documentos/tratar-upload';
import { dependenciasDoChat } from './composicao-chat';
import { dependenciasDoPortao, dependenciasDoPortaoDePropostas } from './composicao';

function armazenamento(): ArmazenamentoSupabase {
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const chavePublica = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !chavePublica) throw new Error('Supabase público não configurado (NEXT_PUBLIC_SUPABASE_URL e chave pública).');
  return new ArmazenamentoSupabase(url, chavePublica);
}

let upload: DependenciasDoPortaoDeUpload | undefined;

export function dependenciasDoUpload(): DependenciasDoPortaoDeUpload {
  if (upload) return upload;
  const base = dependenciasDoPortao();
  upload = {
    verificador: base.verificador,
    upload: { executor: base.executor, documentos: new RepositorioDocumentosSql(), armazenamento: armazenamento(), relogio: base.relogio, ids: base.ids },
  };
  return upload;
}

let portao: DependenciasDoPortaoDeDocumentos | undefined;

/** Processar documento (IA) e decidir lote (confirmar/descartar). Usa o mesmo cliente de IA e o mesmo controle de uso do chat. */
export function dependenciasDosDocumentos(): DependenciasDoPortaoDeDocumentos {
  if (portao) return portao;
  const base = dependenciasDoPortao();
  const propostas = dependenciasDoPortaoDePropostas();
  const { chat } = dependenciasDoChat();
  const lotes = new RepositorioLotesSql();
  portao = {
    verificador: base.verificador,
    processamento: {
      executor: base.executor, documentos: new RepositorioDocumentosSql(), lotes, armazenamento: armazenamento(), ia: chat.ia, uso: chat.uso,
      propostas: { repo: propostas.propostas, snapshot: propostas.snapshot, relogio: base.relogio, ids: base.ids }, ids: base.ids,
    },
    decisao: { executor: base.executor, lotes, confirmacao: propostas, relogio: base.relogio },
  };
  return portao;
}
