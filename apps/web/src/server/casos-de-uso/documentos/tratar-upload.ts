import { obterUsuarioDaRequisicao, extrairTokenDaRequisicao } from '../obter-usuario-da-requisicao';
import type { CredenciaisDaRequisicao } from '../obter-usuario-da-requisicao';
import type { RespostaHttp } from '../cadastros/tratar-cadastro';
import type { VerificadorSessao } from '../../portas/verificador-sessao';
import { iniciarUpload } from './iniciar-upload';
import type { DependenciasDeUpload } from './iniciar-upload';

export interface DependenciasDoPortaoDeUpload {
  upload: DependenciasDeUpload;
  verificador: VerificadorSessao;
}

const MENSAGENS = {
  tipo_nao_permitido: 'Esse tipo de arquivo não é aceito. Envie uma foto (JPEG, PNG ou WebP) ou um PDF.',
  grande_demais: 'O arquivo é grande demais. O limite é 10 MB para fotos e 20 MB para PDFs.',
  vazio: 'O arquivo veio vazio.',
  imagem_ilegivel: 'Não consegui abrir essa imagem. Tente tirar a foto de novo.',
} as const;

/** POST /api/documentos (corpo: os bytes do arquivo já lidos pela rota). */
export async function tratarUpload(
  dep: DependenciasDoPortaoDeUpload,
  req: { bytes: Uint8Array; credenciais: CredenciaisDaRequisicao },
): Promise<RespostaHttp> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  const token = extrairTokenDaRequisicao(req.credenciais);
  if (claims === null || token === null) return { status: 401, corpo: { erro: { campo: 'sessao', mensagem: 'Entre de novo para continuar.' } } };
  const r = await iniciarUpload(dep.upload, claims, token, req.bytes);
  switch (r.tipo) {
    case 'enviado': return { status: 201, corpo: { documento_id: r.documentoId, origem: r.origem } };
    case 'duplicado': return { status: 200, corpo: { duplicado: true, documento_id: r.documentoId, mensagem: 'Este arquivo já foi enviado.' } };
    case 'recusado': return { status: r.motivo === 'grande_demais' ? 413 : 422, corpo: { erro: { campo: 'arquivo', mensagem: MENSAGENS[r.motivo] } } };
  }
}
