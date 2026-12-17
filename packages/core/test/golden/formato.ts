import { z } from 'zod';
import { centavos, competencia, dataCivil, ppm } from '../../src/tipos/marcas.js';
import type { Snapshot } from '../../src/projecao/snapshot.js';

/** Formato dos arquivos golden (sintéticos em `sinteticos/`, reais em `golden-reais/`, fora do git). */

const zCentavos = z.number().int().transform((n) => centavos(n));
const zData = z.string().transform((s) => dataCivil(s));
const zCompetencia = z.string().transform((s) => competencia(s));
const zPpm = z.number().int().transform((n) => ppm(n));

const conta = z.object({
  id: z.string(), nome: z.string(),
  tipo: z.enum(['corrente', 'poupanca', 'dinheiro', 'reserva', 'investimento']),
  entraNoCaixa: z.boolean(), entraNaPosicao: z.boolean(),
}).strict();

const lancamento = z.object({
  id: z.string(),
  tipo: z.enum(['despesa', 'receita', 'transferencia', 'pagamento_fatura', 'pagamento_divida', 'estorno']),
  valor: zCentavos, valorTotal: zCentavos, data: zData,
  contaId: z.string().nullable(), cartaoId: z.string().nullable(), contaDestinoId: z.string().nullable(),
  faturaId: z.string().nullable(), dividaId: z.string().nullable(), compromissoId: z.string().nullable(),
  competencia: zCompetencia.nullable(), rendaId: z.string().nullable(), aReceberId: z.string().nullable(),
  estornaId: z.string().nullable(), nParcelas: z.number().int(), origem: z.string(),
  idExterno: z.string().nullable(), descricao: z.string(),
}).strict();

export const esquemaSnapshot = z.object({
  contas: z.array(conta),
  saldosInformados: z.array(z.object({ contaId: z.string().nullable(), dividaId: z.string().nullable(), data: zData, valor: zCentavos }).strict()),
  cartoes: z.array(z.object({ id: z.string(), nome: z.string(), diaFechamento: z.number().int(), diaVencimento: z.number().int(), contaPagamentoId: z.string() }).strict()),
  faturas: z.array(z.object({
    id: z.string(), competencia: zCompetencia, fechaEm: zData, venceEm: zData, cartaoId: z.string(), totalInformado: zCentavos.nullable(),
  }).strict()),
  lancamentos: z.array(lancamento),
  parcelas: z.array(z.object({
    lancamentoId: z.string(), numero: z.number().int(), total: z.number().int(), valor: zCentavos,
    faturaId: z.string().nullable(), venceEm: zData.nullable(), competencia: zCompetencia,
  }).strict()),
  compromissos: z.array(z.object({
    id: z.string(), descricao: z.string(), valor: zCentavos, recorrencia: z.enum(['mensal', 'anual', 'unica']),
    diaVencimento: z.number().int(), mesVencimento: z.number().int().nullable(), inicio: zData, fim: zData.nullable(),
  }).strict()),
  rendas: z.array(z.object({
    id: z.string(), tipo: z.enum(['fixa', 'pontual', 'variavel']), valor: zCentavos.nullable(), piso: zCentavos.nullable(),
    dia: z.number().int().nullable(), competencia: zCompetencia.nullable(), inicio: zData, fim: zData.nullable(),
  }).strict()),
  aReceber: z.array(z.object({ id: z.string(), valor: zCentavos.nullable(), dataCombinada: zData.nullable(), quitadoEm: zData.nullable() }).strict()),
  dividas: z.array(z.object({
    id: z.string(), descricao: z.string(), taxa: zPpm.nullable(), pagamentoPlanejado: zCentavos.nullable(),
    diaVencimento: z.number().int().nullable(), prioridade: z.number().int(), quitadaEm: zData.nullable(),
  }).strict()),
}).strict();

const degrauEsperado = z.object({
  competencia: z.string(),
  caixaFimMes: z.number().int().optional(),
  posicaoFimMes: z.number().int().optional(),
  entradas: z.number().int().optional(),
  compromissos: z.number().int().optional(),
  faturasPagas: z.number().int().optional(),
  pagamentosDivida: z.number().int().optional(),
  jurosDivida: z.number().int().optional(),
  gastoDiarioTotal: z.number().int().optional(),
  sobra: z.number().int().optional(),
  explicacao: z.string().optional(),
}).strict();

export const esquemaGolden = z.object({
  descricao: z.string(),
  hoje: zData,
  parametros: z.object({ gastoDiario: zCentavos, estrategiaSobra: z.enum(['avalanche', 'ordem_manual']) }).strict(),
  snapshot: esquemaSnapshot,
  esperado: z.object({ mesSaida: z.string().nullable().optional(), degraus: z.array(degrauEsperado) }).strict(),
}).strict();

export type Golden = z.output<typeof esquemaGolden>;
export type DegrauEsperado = z.infer<typeof degrauEsperado>;
export type SnapshotDoGolden = Snapshot;
