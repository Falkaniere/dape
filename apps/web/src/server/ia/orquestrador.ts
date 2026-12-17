import type { ClaimsUsuario, ExecutorTransacional, Tx } from '../portas/executor-transacional';
import { ErroIa } from '../portas/cliente-ia';
import type { BlocoEntradaIa, ClienteIa, MensagemIa, RespostaIa } from '../portas/cliente-ia';
import type { RepositorioConversas } from '../portas/repositorio-conversas';
import { acertarUso, reservarUso } from '../casos-de-uso/ia/controle-de-uso';
import type { DependenciasDeUso } from '../casos-de-uso/ia/controle-de-uso';
import { definicoesDasTools } from './tools/definicoes';
import { despacharTool } from './tools/despachar';
import type { DependenciasDasTools } from './tools/despachar';
import { PROMPT_SISTEMA } from './prompt-sistema';
import { TEMPLATES, templateParaNumeroSemFonte } from './templates';
import type { ChaveDeTemplate } from './templates';
import { verificarNumeros } from './verificador-numeros';

export const MAX_ITERACOES_DE_TOOL = 4;
export const MAX_MENSAGENS_DE_CONTEXTO = 10;
/** Reserva do limite mensal antes de cada turno (micro-US$): cobre o pior caso de 4 iterações no Haiku. */
export const CUSTO_MAXIMO_DO_TURNO_MICROUSD = 20_000;

export interface DependenciasDoChat {
  executor: ExecutorTransacional;
  ia: ClienteIa;
  conversas: RepositorioConversas;
  uso: DependenciasDeUso;
  tools: DependenciasDasTools;
  ids: () => string;
}

export type RespostaDoChat =
  | { tipo: 'resposta'; mensagemDoUsuarioId: string; texto: string; propostaIds: string[] }
  /** Falha de IA (timeout, 5xx, recusa, limite, sem aceite): o app mostra o formulário manual com o texto original. */
  | { tipo: 'falha'; motivo: ChaveDeTemplate; texto: string; formulario: { descricao: string } };

function falhaDe(motivo: ChaveDeTemplate, textoOriginal: string): RespostaDoChat {
  return { tipo: 'falha', motivo, texto: TEMPLATES[motivo], formulario: { descricao: textoOriginal } };
}

function motivoDoErro(erro: unknown): ChaveDeTemplate {
  if (erro instanceof ErroIa) return erro.codigo === 'recusa' ? 'recusa' : erro.codigo === 'tempo_esgotado' ? 'tempo_esgotado' : 'ia_indisponivel';
  return 'ia_indisponivel';
}

function propostaDe(conteudo: string): string | null {
  try {
    const id = (JSON.parse(conteudo) as { proposta_id?: unknown }).proposta_id;
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

/**
 * Um turno de conversa. A IA nunca vê saldos nem o dono do registro; só propõe (a confirmação é outra rota).
 * Nenhuma transação fica aberta durante as chamadas à IA: cada etapa abre a sua.
 */
export async function conversar(dep: DependenciasDoChat, claims: ClaimsUsuario, textoDoUsuario: string): Promise<RespostaDoChat> {
  const rodar = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => dep.executor.comTransacaoDoUsuario(claims, fn, { escrita: true });

  // 1) portão (consentimento + limite), mensagem do usuário e contexto
  const inicio = await rodar(async (tx) => {
    const reserva = await reservarUso(dep.uso, tx, CUSTO_MAXIMO_DO_TURNO_MICROUSD);
    if (!reserva.ok) return { recusa: reserva.motivo };
    const conversaId = await dep.conversas.conversaAtual(tx, dep.ids());
    const historico = await dep.conversas.ultimas(tx, conversaId, MAX_MENSAGENS_DE_CONTEXTO);
    const mensagemId = dep.ids();
    await dep.conversas.adicionar(tx, { id: mensagemId, conversaId, papel: 'usuario', texto: textoDoUsuario });
    const { snapshot } = await dep.tools.mapa.snapshot.carregar(tx);
    return {
      conversaId, mensagemId, historico,
      hoje: dep.uso.relogio.hoje(),
      contas: snapshot.contas.map((c) => ({ id: c.id, nome: c.nome })),
      cartoes: snapshot.cartoes.map((c) => ({ id: c.id, nome: c.nome })),
    };
  });
  if ('recusa' in inicio) return falhaDe(inicio.recusa, textoDoUsuario);

  const nomesContas = [...inicio.contas, ...inicio.cartoes].map((m) => m.nome);
  const contexto = `Hoje é ${inicio.hoje}. Contas: ${JSON.stringify(inicio.contas)}. Cartões: ${JSON.stringify(inicio.cartoes)}.`;
  const mensagens: MensagemIa[] = [
    ...inicio.historico.filter((m) => m.papel !== 'sistema').map((m): MensagemIa => ({ papel: m.papel === 'usuario' ? 'user' : 'assistant', conteudo: m.texto })),
    { papel: 'user', conteudo: [{ tipo: 'texto', texto: contexto }, { tipo: 'texto', texto: textoDoUsuario }] },
  ];
  const tools = definicoesDasTools();
  const resultadosDeTools: string[] = [];
  const propostaIds: string[] = [];
  let custo = 0;
  let ultimo: RespostaIa | null = null;
  const soma = { entrada: 0, saida: 0, cacheEscrita: 0, cacheLeitura: 0 };

  const acertar = (tx: Tx): Promise<void> =>
    acertarUso(dep.uso, tx, CUSTO_MAXIMO_DO_TURNO_MICROUSD, custo, {
      rota: 'chat', modelo: ultimo?.modelo ?? 'nenhum', tokensEntrada: soma.entrada, tokensSaida: soma.saida,
      tokensCacheEscrita: soma.cacheEscrita, tokensCacheLeitura: soma.cacheLeitura,
    });

  try {
    for (let iteracao = 0; iteracao <= MAX_ITERACOES_DE_TOOL; iteracao++) {
      const r = await dep.ia.conversar({ rota: 'texto', system: PROMPT_SISTEMA, tools, mensagens });
      ultimo = r;
      custo += r.custoMicroUsd;
      soma.entrada += r.uso.entrada; soma.saida += r.uso.saida; soma.cacheEscrita += r.uso.cacheEscrita; soma.cacheLeitura += r.uso.cacheLeitura;

      const usos = r.blocos.filter((b) => b.tipo === 'tool_use');
      if (r.parou !== 'tool_use' || usos.length === 0) {
        const bruto = r.blocos.flatMap((b) => (b.tipo === 'texto' ? [b.texto] : [])).join('\n').trim();
        const verificado = verificarNumeros(bruto, { toolResults: resultadosDeTools, mensagensUsuario: [...inicio.historico.filter((m) => m.papel === 'usuario').map((m) => m.texto), textoDoUsuario], nomesContas }, inicio.hoje);
        const texto = bruto === '' ? TEMPLATES.ia_indisponivel : verificado.ok ? bruto : templateParaNumeroSemFonte();
        const mensagemId = dep.ids();
        await rodar(async (tx) => {
          await dep.conversas.adicionar(tx, { id: mensagemId, conversaId: inicio.conversaId, papel: 'assistente', texto });
          await acertar(tx);
        });
        return { tipo: 'resposta', mensagemDoUsuarioId: inicio.mensagemId, texto, propostaIds };
      }
      if (iteracao === MAX_ITERACOES_DE_TOOL) break;

      mensagens.push({ papel: 'assistant', conteudo: r.blocos.map((b): BlocoEntradaIa => (b.tipo === 'texto' ? b : { tipo: 'tool_use', id: b.id, nome: b.nome, entrada: b.entrada })) });
      const retornos: BlocoEntradaIa[] = [];
      for (const uso of usos) {
        const resultado = await rodar((tx) => despacharTool(dep.tools, tx, uso.nome, uso.entrada, { mensagemId: inicio.mensagemId }));
        if (!resultado.erro) {
          resultadosDeTools.push(resultado.conteudo);
          const propostaId = propostaDe(resultado.conteudo);
          if (propostaId !== null) propostaIds.push(propostaId);
        }
        retornos.push({ tipo: 'tool_result', id: uso.id, conteudo: resultado.conteudo, erro: resultado.erro });
      }
      mensagens.push({ papel: 'user', conteudo: retornos });
    }
    await rodar(acertar);
    return falhaDe('ia_indisponivel', textoDoUsuario);
  } catch (erro) {
    await rodar(acertar);
    return falhaDe(motivoDoErro(erro), textoDoUsuario);
  }
}
