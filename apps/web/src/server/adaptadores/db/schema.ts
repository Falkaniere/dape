import { bigint, boolean, date, integer, jsonb, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Espelho das migrations (supabase/migrations). A fonte da verdade de RLS, grants, checks e triggers é o SQL:
 * aqui não há `pgPolicy`. Dinheiro em `bigint` (modo bigint) e datas civis como string 'YYYY-MM-DD'.
 */
export const app = pgSchema('app');

const dinheiro = (nome: string) => bigint(nome, { mode: 'bigint' });
const dataCivil = (nome: string) => date(nome, { mode: 'string' });
const instante = (nome: string) => timestamp(nome, { withTimezone: true, mode: 'string' });

export const tipoConta = app.enum('tipo_conta', ['corrente', 'poupanca', 'dinheiro', 'reserva', 'investimento']);
export const estrategiaSobra = app.enum('estrategia_sobra', ['avalanche', 'ordem_manual']);
export const tipoLancamento = app.enum('tipo_lancamento', [
  'despesa', 'receita', 'transferencia', 'pagamento_fatura', 'pagamento_divida', 'estorno',
]);
export const origemLancamento = app.enum('origem_lancamento', ['manual', 'chat', 'foto', 'pdf', 'ofx', 'csv', 'open_finance']);
export const recorrencia = app.enum('recorrencia', ['mensal', 'anual', 'unica']);
export const tipoRenda = app.enum('tipo_renda', ['fixa', 'pontual', 'variavel']);
export const papelMensagem = app.enum('papel_mensagem', ['usuario', 'assistente', 'sistema']);
export const statusProposta = app.enum('status_proposta', ['pendente', 'confirmada', 'descartada', 'expirada']);

export const usuarios = app.table('usuarios', {
  userId: uuid('user_id').primaryKey(),
  nomeExibicao: text('nome_exibicao'),
  versaoDados: bigint('versao_dados', { mode: 'number' }).notNull(),
  criadoEm: instante('criado_em').notNull(),
});

export const preferencias = app.table('preferencias', {
  userId: uuid('user_id').primaryKey(),
  estrategiaSobra: estrategiaSobra('estrategia_sobra').notNull(),
  gastoDiarioCentavos: dinheiro('gasto_diario_centavos').notNull(),
  dataAlvo: dataCivil('data_alvo'),
  limiteIaMensalMicrousd: dinheiro('limite_ia_mensal_microusd').notNull(),
});

export const consentimentos = app.table('consentimentos', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  versaoTermo: text('versao_termo').notNull(),
  aceitoEm: instante('aceito_em').notNull(),
  revogadoEm: instante('revogado_em'),
});

export const contas = app.table('contas', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  nome: text('nome').notNull(),
  tipo: tipoConta('tipo').notNull(),
  entraNoCaixa: boolean('entra_no_caixa').notNull(),
  entraNaPosicao: boolean('entra_na_posicao').notNull(),
  arquivadaEm: instante('arquivada_em'),
  criadoEm: instante('criado_em').notNull(),
});

export const saldosInformados = app.table('saldos_informados', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  contaId: uuid('conta_id'),
  dividaId: uuid('divida_id'),
  data: dataCivil('data').notNull(),
  valorCentavos: dinheiro('valor_centavos').notNull(),
  origem: text('origem').notNull(),
  criadoEm: instante('criado_em').notNull(),
});

export const cartoes = app.table('cartoes', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  nome: text('nome').notNull(),
  diaFechamento: integer('dia_fechamento').notNull(),
  diaVencimento: integer('dia_vencimento').notNull(),
  contaPagamentoId: uuid('conta_pagamento_id').notNull(),
  arquivadoEm: instante('arquivado_em'),
  criadoEm: instante('criado_em').notNull(),
});

export const faturas = app.table('faturas', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  cartaoId: uuid('cartao_id').notNull(),
  competencia: dataCivil('competencia').notNull(),
  fechaEm: dataCivil('fecha_em').notNull(),
  venceEm: dataCivil('vence_em').notNull(),
  totalInformadoCentavos: dinheiro('total_informado_centavos'),
  criadoEm: instante('criado_em').notNull(),
});

export const dividas = app.table('dividas', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  tipo: text('tipo').notNull(),
  credor: text('credor').notNull(),
  taxaMensalPpm: integer('taxa_mensal_ppm'),
  pagamentoPlanejadoCentavos: dinheiro('pagamento_planejado_centavos'),
  diaVencimento: integer('dia_vencimento'),
  prioridade: integer('prioridade').notNull(),
  quitadaEm: dataCivil('quitada_em'),
  criadoEm: instante('criado_em').notNull(),
});

export const compromissos = app.table('compromissos', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  descricao: text('descricao').notNull(),
  valorCentavos: dinheiro('valor_centavos').notNull(),
  recorrencia: recorrencia('recorrencia').notNull(),
  diaVencimento: integer('dia_vencimento').notNull(),
  mesVencimento: integer('mes_vencimento'),
  inicio: dataCivil('inicio').notNull(),
  fim: dataCivil('fim'),
  contaId: uuid('conta_id'),
  cartaoId: uuid('cartao_id'),
  arquivadoEm: instante('arquivado_em'),
  criadoEm: instante('criado_em').notNull(),
});

export const rendas = app.table('rendas', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  tipo: tipoRenda('tipo').notNull(),
  descricao: text('descricao').notNull(),
  valorCentavos: dinheiro('valor_centavos'),
  pisoCentavos: dinheiro('piso_centavos'),
  dia: integer('dia'),
  competencia: dataCivil('competencia'),
  inicio: dataCivil('inicio').notNull(),
  fim: dataCivil('fim'),
  contaId: uuid('conta_id').notNull(),
  arquivadaEm: instante('arquivada_em'),
  criadoEm: instante('criado_em').notNull(),
});

export const terceiros = app.table('terceiros', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  apelido: text('apelido').notNull(),
  criadoEm: instante('criado_em').notNull(),
});

export const lancamentos = app.table('lancamentos', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  tipo: tipoLancamento('tipo').notNull(),
  valorCentavos: dinheiro('valor_centavos').notNull(),
  valorTotalCentavos: dinheiro('valor_total_centavos').notNull(),
  data: dataCivil('data').notNull(),
  descricao: text('descricao').notNull(),
  categoria: text('categoria'),
  contaId: uuid('conta_id'),
  cartaoId: uuid('cartao_id'),
  contaDestinoId: uuid('conta_destino_id'),
  faturaId: uuid('fatura_id'),
  dividaId: uuid('divida_id'),
  compromissoId: uuid('compromisso_id'),
  competencia: dataCivil('competencia'),
  rendaId: uuid('renda_id'),
  aReceberId: uuid('a_receber_id'),
  estornaId: uuid('estorna_id'),
  duplicataDeId: uuid('duplicata_de_id'),
  parcelas: integer('parcelas').notNull(),
  jurosPpm: integer('juros_ppm'),
  origem: origemLancamento('origem').notNull(),
  idExterno: text('id_externo'),
  documentoId: uuid('documento_id'),
  propostaId: uuid('proposta_id'),
  criadoEm: instante('criado_em').notNull(),
  desfeitoEm: instante('desfeito_em'),
});

export const aReceber = app.table('a_receber', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  terceiroId: uuid('terceiro_id').notNull(),
  lancamentoId: uuid('lancamento_id').notNull(),
  valorCentavos: dinheiro('valor_centavos'),
  dataCombinada: dataCivil('data_combinada'),
  quitadoEm: dataCivil('quitado_em'),
  criadoEm: instante('criado_em').notNull(),
});

export const parcelas = app.table('parcelas', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  lancamentoId: uuid('lancamento_id').notNull(),
  numero: integer('numero').notNull(),
  total: integer('total').notNull(),
  valorCentavos: dinheiro('valor_centavos').notNull(),
  faturaId: uuid('fatura_id'),
  venceEm: dataCivil('vence_em'),
  competencia: dataCivil('competencia').notNull(),
  criadoEm: instante('criado_em').notNull(),
});

export const conversas = app.table('conversas', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  criadoEm: instante('criado_em').notNull(),
});

export const mensagens = app.table('mensagens', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  conversaId: uuid('conversa_id').notNull(),
  papel: papelMensagem('papel').notNull(),
  texto: text('texto').notNull(),
  criadoEm: instante('criado_em').notNull(),
});

export const documentos = app.table('documentos', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  caminho: text('caminho').notNull(),
  mime: text('mime').notNull(),
  bytes: dinheiro('bytes').notNull(),
  sha256: text('sha256').notNull(),
  status: text('status').notNull(),
  apagarEm: instante('apagar_em'),
  apagadoEm: instante('apagado_em'),
  criadoEm: instante('criado_em').notNull(),
});

export const lotes = app.table('lotes', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  documentoId: uuid('documento_id').notNull(),
  origem: text('origem').notNull(),
  criadoEm: instante('criado_em').notNull(),
  decididoEm: instante('decidido_em'),
});

export const propostas = app.table('propostas', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  loteId: uuid('lote_id'),
  mensagemId: uuid('mensagem_id'),
  status: statusProposta('status').notNull(),
  dados: jsonb('dados').notNull(),
  camposFaltantes: text('campos_faltantes').array().notNull(),
  suspeitaDuplicataDe: uuid('suspeita_duplicata_de'),
  lancamentoId: uuid('lancamento_id'),
  expiraEm: instante('expira_em').notNull(),
  criadoEm: instante('criado_em').notNull(),
});

export const usoIa = app.table('uso_ia', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  rota: text('rota').notNull(),
  modelo: text('modelo').notNull(),
  tokensEntrada: integer('tokens_entrada').notNull(),
  tokensSaida: integer('tokens_saida').notNull(),
  tokensCacheEscrita: integer('tokens_cache_escrita').notNull(),
  tokensCacheLeitura: integer('tokens_cache_leitura').notNull(),
  custoMicrousd: dinheiro('custo_microusd').notNull(),
  criadoEm: instante('criado_em').notNull(),
});

export const usoIaMensal = app.table('uso_ia_mensal', {
  userId: uuid('user_id').notNull(),
  mes: dataCivil('mes').notNull(),
  reservadoMicrousd: dinheiro('reservado_microusd').notNull(),
  gastoMicrousd: dinheiro('gasto_microusd').notNull(),
});

export const idempotencia = app.table('idempotencia', {
  userId: uuid('user_id').notNull(),
  chave: uuid('chave').notNull(),
  rota: text('rota').notNull(),
  statusHttp: integer('status_http').notNull(),
  recursoId: uuid('recurso_id'),
  criadoEm: instante('criado_em').notNull(),
});

export const eventos = app.table('eventos', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  acao: text('acao').notNull(),
  entidade: text('entidade').notNull(),
  entidadeId: uuid('entidade_id'),
  criadoEm: instante('criado_em').notNull(),
});

/** Todas as tabelas, para o teste que confere o schema contra o banco migrado. */
export const todasAsTabelas = {
  usuarios, preferencias, consentimentos, contas, saldos_informados: saldosInformados, cartoes, faturas, dividas,
  compromissos, rendas, terceiros, lancamentos, a_receber: aReceber, parcelas, conversas, mensagens, documentos, lotes,
  propostas, uso_ia: usoIa, uso_ia_mensal: usoIaMensal, idempotencia, eventos,
} as const;
