import { z } from 'zod';
import { obterUsuarioDaRequisicao } from '../obter-usuario-da-requisicao';
import type { CredenciaisDaRequisicao } from '../obter-usuario-da-requisicao';
import type { RespostaHttp } from '../cadastros/tratar-cadastro';
import { conversar } from '../../ia/orquestrador';
import type { DependenciasDoChat } from '../../ia/orquestrador';
import type { ClaimsUsuario } from '../../portas/executor-transacional';
import type { LimiteDeTaxa } from '../../portas/limite-de-taxa';
import type { VerificadorSessao } from '../../portas/verificador-sessao';

export interface DependenciasDoPortaoDoChat {
  chat: DependenciasDoChat;
  verificador: VerificadorSessao;
  limite: LimiteDeTaxa;
}

export const TAMANHO_MAXIMO_DA_MENSAGEM = 2000;
const esquema = z.strictObject({ texto: z.string().trim().min(1).max(TAMANHO_MAXIMO_DA_MENSAGEM) });

export type EntradaDoChat =
  | { ok: true; claims: ClaimsUsuario; texto: string }
  | { ok: false; resposta: RespostaHttp };

/** Sessão verificada e corpo validado. Separado da execução para a rota poder responder 401/422 antes de abrir o fluxo. */
export async function validarEntradaDoChat(
  dep: Pick<DependenciasDoPortaoDoChat, 'verificador' | 'limite'>,
  req: { corpo: unknown; credenciais: CredenciaisDaRequisicao },
): Promise<EntradaDoChat> {
  const claims = await obterUsuarioDaRequisicao(req.credenciais, dep.verificador);
  if (claims === null) return { ok: false, resposta: { status: 401, corpo: { erro: { campo: 'sessao', mensagem: 'Entre de novo para continuar.' } } } };
  const corpo = esquema.safeParse(req.corpo);
  if (!corpo.success) {
    return { ok: false, resposta: { status: 422, corpo: { erro: { campo: 'texto', mensagem: 'Escreva uma mensagem de até 2.000 caracteres.' } } } };
  }
  if (!(await dep.limite.permitir(claims))) {
    return { ok: false, resposta: { status: 429, corpo: { erro: { campo: 'limite', mensagem: 'Calma: são no máximo 10 mensagens por minuto. Tente de novo daqui a pouco.' } } } };
  }
  return { ok: true, claims, texto: corpo.data.texto };
}

/** POST /api/chat. A falha de IA NÃO é erro HTTP: é uma resposta 200 com o formulário manual. */
export async function tratarChat(
  dep: DependenciasDoPortaoDoChat,
  req: { corpo: unknown; credenciais: CredenciaisDaRequisicao },
): Promise<RespostaHttp> {
  const entrada = await validarEntradaDoChat(dep, req);
  if (!entrada.ok) return entrada.resposta;
  return { status: 200, corpo: await conversar(dep.chat, entrada.claims, entrada.texto) };
}
