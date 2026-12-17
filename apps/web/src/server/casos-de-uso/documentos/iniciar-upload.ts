import { createHash } from 'node:crypto';
import type { ArmazenamentoDoUsuario } from '../../portas/armazenamento';
import type { ClaimsUsuario, ExecutorTransacional } from '../../portas/executor-transacional';
import type { RepositorioDocumentos } from '../../portas/repositorio-documentos';
import type { Relogio } from '../../portas/relogio';
import { processarImagem } from './processar-imagem';
import { detectarTipo, LIMITE_DE_IMAGEM_BYTES, LIMITE_DE_PDF_BYTES } from './tipos-de-arquivo';

export interface DependenciasDeUpload {
  executor: ExecutorTransacional;
  documentos: RepositorioDocumentos;
  armazenamento: ArmazenamentoDoUsuario;
  relogio: Relogio;
  ids: () => string;
}

export type ResultadoDoUpload =
  | { tipo: 'enviado'; documentoId: string; origem: 'foto' | 'pdf' }
  | { tipo: 'duplicado'; documentoId: string }
  | { tipo: 'recusado'; motivo: 'tipo_nao_permitido' | 'grande_demais' | 'vazio' | 'imagem_ilegivel' };

const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Valida (magic bytes e tamanho), calcula o sha256 do arquivo recebido e, se já existe, para ANTES de qualquer IA.
 * Imagens são re-codificadas (sem metadados). Caminho no bucket: `{user_id}/{documento_id}`, com o dono vindo da sessão.
 */
export async function iniciarUpload(dep: DependenciasDeUpload, claims: ClaimsUsuario, token: string, bytes: Uint8Array): Promise<ResultadoDoUpload> {
  if (bytes.length === 0) return { tipo: 'recusado', motivo: 'vazio' };
  const tipo = detectarTipo(bytes);
  if (tipo === null) return { tipo: 'recusado', motivo: 'tipo_nao_permitido' };
  if (bytes.length > (tipo.tipo === 'pdf' ? LIMITE_DE_PDF_BYTES : LIMITE_DE_IMAGEM_BYTES)) return { tipo: 'recusado', motivo: 'grande_demais' };

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const existente = await dep.executor.comTransacaoDoUsuario(claims, (tx) => dep.documentos.buscarPorHash(tx, sha256));
  if (existente) return { tipo: 'duplicado', documentoId: existente.id };

  let conteudo: Uint8Array = bytes;
  let mime: string = tipo.mime;
  if (tipo.tipo === 'imagem') {
    try {
      conteudo = await processarImagem(bytes);
      mime = 'image/jpeg';
    } catch {
      return { tipo: 'recusado', motivo: 'imagem_ilegivel' };
    }
  }

  const documentoId = dep.ids();
  const caminho = `${claims.sub}/${documentoId}`;
  await dep.armazenamento.enviar(token, caminho, conteudo, mime);
  const inserido = await dep.executor.comTransacaoDoUsuario(
    claims,
    (tx) => dep.documentos.inserir(tx, { id: documentoId, caminho, mime, bytes: conteudo.length, sha256, apagarEm: new Date(dep.relogio.agora().getTime() + SETE_DIAS_MS) }),
    { escrita: true },
  );
  if (!inserido) {
    const vencedor = await dep.executor.comTransacaoDoUsuario(claims, (tx) => dep.documentos.buscarPorHash(tx, sha256));
    return { tipo: 'duplicado', documentoId: vencedor?.id ?? documentoId };
  }
  return { tipo: 'enviado', documentoId, origem: tipo.tipo === 'pdf' ? 'pdf' : 'foto' };
}
