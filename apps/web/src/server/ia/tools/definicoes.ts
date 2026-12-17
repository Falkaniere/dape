import { z } from 'zod';
import type { DefinicaoTool } from '../../portas/cliente-ia';
import { esquemaEntradaLancamento } from '../../validacao/entrada-lancamento';

/** Resultado devolvido ao modelo como `tool_result`. Erro vem com uma instrução curta do que fazer. */
export type ResultadoTool = { conteudo: string; erro: boolean };

export const PERGUNTAS_DO_MAPA = ['resumo', 'mes_saida', 'gasto_diario', 'caixa_do_mes', 'dividas', 'gasto_para_data'] as const;
export const TIPOS_DE_LISTAGEM = ['todas', 'contas', 'cartoes', 'compromissos', 'dividas', 'rendas'] as const;

export const esquemaConsultarMapa = z.strictObject({
  pergunta: z.enum(PERGUNTAS_DO_MAPA),
  competencia_texto: z.string().nullable(),
  data_alvo_texto: z.string().nullable(),
});

export const esquemaSimularCompra = z.strictObject({
  valor_texto: z.string(),
  parcelas_texto: z.string().nullable(),
  juros_texto: z.string().nullable(),
  meio_id: z.string().nullable(),
  data_texto: z.string().nullable(),
});

export const esquemaListarContas = z.strictObject({ tipo: z.enum(TIPOS_DE_LISTAGEM) });

export const NOMES_DAS_TOOLS = ['propor_lancamento', 'consultar_mapa', 'simular_compra', 'listar_contas'] as const;
export type NomeDaTool = (typeof NOMES_DAS_TOOLS)[number];

const DESCRICOES: Record<NomeDaTool, string> = {
  propor_lancamento:
    'Cria uma PROPOSTA de lançamento (nada é gravado até o usuário confirmar). Copie valores, datas, parcelas e juros literalmente como o usuário escreveu, em texto. Não calcule nada.',
  consultar_mapa:
    'Lê o mapa do usuário já calculado pelo app: resumo, mês de saída, gasto diário, caixa de um mês, dívidas ou o gasto diário para sair até uma data. Devolve frases prontas; não refaça contas.',
  simular_compra:
    'Simula uma compra hipotética e compara antes e depois (mês de saída, gasto diário, meses com caixa negativo). Não grava nada. Valores e parcelas em texto, como o usuário escreveu.',
  listar_contas:
    'Lista nomes, ids e dados cadastrais de contas, cartões, compromissos, dívidas e rendas. Não devolve saldos. Use para achar o id certo antes de propor um lançamento.',
};

const ESQUEMAS = {
  propor_lancamento: esquemaEntradaLancamento,
  consultar_mapa: esquemaConsultarMapa,
  simular_compra: esquemaSimularCompra,
  listar_contas: esquemaListarContas,
} as const;

export function jsonSchemaDaTool(nome: NomeDaTool): Record<string, unknown> {
  const esquema = z.toJSONSchema(ESQUEMAS[nome], { io: 'input' }) as Record<string, unknown>;
  delete esquema['$schema'];
  return esquema;
}

/** As quatro tools, com `strict: true`. Ordem e conteúdo fixos: fazem parte do prefixo cacheável. */
export function definicoesDasTools(): DefinicaoTool[] {
  return NOMES_DAS_TOOLS.map((nome) => ({ name: nome, description: DESCRICOES[nome], input_schema: jsonSchemaDaTool(nome), strict: true }));
}

export function erroDeEntrada(nome: NomeDaTool): ResultadoTool {
  return { erro: true, conteudo: `Entrada inválida para ${nome}. Revise os campos e chame de novo, copiando os valores como o usuário escreveu.` };
}

export function resultadoOk(valor: unknown): ResultadoTool {
  return { erro: false, conteudo: typeof valor === 'string' ? valor : JSON.stringify(valor) };
}
