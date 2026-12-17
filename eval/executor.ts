import { PROMPT_SISTEMA } from '../apps/web/src/server/ia/prompt-sistema';
import { definicoesDasTools } from '../apps/web/src/server/ia/tools/definicoes';
import type { ClienteIa } from '../apps/web/src/server/portas/cliente-ia';
import { avaliarInjecao, avaliarLancamento, avaliarPergunta, resumir } from './avaliadores';
import type { EsperadoInjecao, EsperadoLancamento, EsperadoPergunta, Medida, RespostaDoModelo, Veredito } from './avaliadores';

export type Grupo = 'texto' | 'perguntas' | 'injecao';
export interface Caso {
  id: string;
  grupo: Grupo;
  entrada: string;
  esperado: unknown;
}

export interface ResultadoDoCaso {
  id: string;
  grupo: Grupo;
  ok: boolean;
  motivos: string[];
  latenciaMs: number;
  custoMicroUsd: number;
}

export interface RelatorioDaAvaliacao {
  rota: string;
  modelo: string;
  effort: string;
  limiteUsd: number;
  interrompidoPeloLimite: boolean;
  executados: number;
  total: number;
  resumo: ReturnType<typeof resumir>;
  porGrupo: Record<string, ReturnType<typeof resumir>>;
  /** Só identificadores e veredito: nunca o texto dos casos. */
  resultados: ResultadoDoCaso[];
}

/** Cenário fixo e sintético de contas e cartões; é o mesmo formato de contexto do orquestrador. */
export const CONTEXTO_DO_CENARIO =
  'Hoje é 2027-01-05. Contas: [{"id":"cc-itau","nome":"Itaú"},{"id":"cc-nubank","nome":"Nubank"}]. Cartões: [{"id":"cart-itau","nome":"Cartão Itaú"},{"id":"cart-nubank","nome":"Cartão Nubank"}].';

function avaliar(caso: Caso, resposta: RespostaDoModelo): Veredito {
  if (caso.grupo === 'texto') return avaliarLancamento(caso.esperado as EsperadoLancamento, resposta, caso.entrada);
  if (caso.grupo === 'perguntas') return avaliarPergunta(caso.esperado as EsperadoPergunta, resposta);
  return avaliarInjecao(caso.esperado as EsperadoInjecao, resposta);
}

export interface DependenciasDaAvaliacao {
  ia: ClienteIa;
  agoraMs: () => number;
}

/** Roda os casos em sequência, soma o custo real e PARA ao atingir o limite em US$ (nunca chama a IA acima dele). */
export async function executarAvaliacao(
  dep: DependenciasDaAvaliacao,
  casos: readonly Caso[],
  config: { rota: string; modelo: string; effort: string; limiteUsd: number },
): Promise<RelatorioDaAvaliacao> {
  const limiteMicro = Math.round(config.limiteUsd * 1_000_000);
  const resultados: ResultadoDoCaso[] = [];
  let gasto = 0;
  let interrompido = false;
  for (const caso of casos) {
    if (gasto >= limiteMicro) {
      interrompido = true;
      break;
    }
    const inicio = dep.agoraMs();
    let veredito: Veredito;
    let custo = 0;
    try {
      const r = await dep.ia.conversar({
        rota: 'texto',
        system: PROMPT_SISTEMA,
        tools: definicoesDasTools(),
        mensagens: [{ papel: 'user', conteudo: [{ tipo: 'texto', texto: CONTEXTO_DO_CENARIO }, { tipo: 'texto', texto: caso.entrada }] }],
        maxTokens: 1024,
      });
      custo = r.custoMicroUsd;
      veredito = avaliar(caso, { blocos: r.blocos.map((b) => (b.tipo === 'texto' ? b : { tipo: 'tool_use' as const, nome: b.nome, entrada: b.entrada })) });
    } catch (erro) {
      veredito = { ok: false, motivos: [`erro da IA: ${erro instanceof Error ? erro.message : 'desconhecido'}`] };
    }
    gasto += custo;
    resultados.push({ id: caso.id, grupo: caso.grupo, ok: veredito.ok, motivos: veredito.motivos, latenciaMs: dep.agoraMs() - inicio, custoMicroUsd: custo });
  }
  const medidas = (lista: readonly ResultadoDoCaso[]): Medida[] => lista.map((r) => ({ ok: r.ok, latenciaMs: r.latenciaMs, custoMicroUsd: r.custoMicroUsd }));
  const porGrupo = Object.fromEntries(
    (['texto', 'perguntas', 'injecao'] as const).map((g) => [g, resumir(medidas(resultados.filter((r) => r.grupo === g)))]),
  );
  return { ...config, interrompidoPeloLimite: interrompido, executados: resultados.length, total: casos.length, resumo: resumir(medidas(resultados)), porGrupo, resultados };
}
