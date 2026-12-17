import { z } from 'zod';

/** Categorias: lista fixa no código (a IA escolhe uma ou devolve null). */
export const CATEGORIAS = [
  'mercado', 'restaurantes', 'transporte', 'moradia', 'contas', 'saude', 'educacao', 'lazer', 'compras', 'dividas', 'outros',
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export const TIPOS_DE_LANCAMENTO = ['despesa', 'receita', 'transferencia', 'pagamento_fatura', 'pagamento_divida', 'estorno'] as const;

/**
 * Entrada de `propor_lancamento` (docs/plano.md §5): MESMO formato para o formulário manual e para a IA.
 * Todos os campos obrigatórios; os opcionais são `T | null` (exigência do modo strict). Valores, datas, parcelas
 * e juros chegam como TEXTO e o core interpreta. Nenhum campo de dono do registro.
 */
export const esquemaEntradaLancamento = z.strictObject({
  tipo: z.enum(TIPOS_DE_LANCAMENTO),
  valor_texto: z.string(),
  descricao: z.string(),
  data_texto: z.string().nullable(),
  meio_id: z.string().nullable(),
  destino_id: z.string().nullable(),
  parcelas_texto: z.string().nullable(),
  juros_texto: z.string().nullable(),
  categoria: z.enum(CATEGORIAS).nullable(),
  estorna_lancamento_id: z.string().nullable(),
  vinculo_id: z.string().nullable(),
  terceiro_apelido: z.string().nullable(),
});
export type EntradaLancamento = z.infer<typeof esquemaEntradaLancamento>;

/** Rascunho já interpretado pelo core e gravado em `propostas.dados` (validado de novo na confirmação). */
export const esquemaDadosProposta = z.strictObject({
  tipo: z.enum(TIPOS_DE_LANCAMENTO),
  valor: z.number().int().positive().nullable(),
  valorTotal: z.number().int().positive().nullable(),
  descricao: z.string(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  meioId: z.string().nullable(),
  meioTipo: z.enum(['conta', 'cartao']).nullable(),
  destinoId: z.string().nullable(),
  parcelas: z.number().int().min(1).max(120),
  jurosPpm: z.number().int().min(0).nullable(),
  categoria: z.enum(CATEGORIAS).nullable(),
  estornaId: z.string().nullable(),
  vinculoId: z.string().nullable(),
  vinculoTipo: z.enum(['fatura', 'divida', 'compromisso', 'renda', 'a_receber']).nullable(),
  terceiroApelido: z.string().nullable(),
  origem: z.enum(['manual', 'chat', 'foto', 'pdf']),
  kind: z.enum(['lancamento', 'a_receber']),
  /** Só em propostas `a_receber`: id da proposta do lançamento a que ela pertence. */
  propostaDoLancamentoId: z.string().nullable(),
  /** Linha extraída de documento: texto "PARC 03/10" já lido. */
  parcelaDoDocumento: z.object({ numero: z.number().int(), total: z.number().int() }).nullable(),
});
export type DadosProposta = z.infer<typeof esquemaDadosProposta>;
