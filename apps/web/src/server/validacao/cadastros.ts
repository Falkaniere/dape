import { z } from 'zod';
import { centavos, competencia, lerDataTexto, lerJurosTexto, lerValorBR } from '@dape/core';
import type { Centavos, Competencia, DataCivil, Ppm } from '@dape/core';

/**
 * Validação dos cadastros: Zod `strict` (qualquer campo desconhecido, como o dono do registro, é rejeitado) e leitura
 * dos textos pelo core. O dono do registro nunca existe aqui: vem da sessão verificada.
 */

export interface ErroValidacao {
  campo: string;
  mensagem: string;
}
export type ResultadoValidacao<T> = { ok: true; valor: T } | { ok: false; erro: ErroValidacao };

export type TipoConta = 'corrente' | 'poupanca' | 'dinheiro' | 'reserva' | 'investimento';

interface Base {
  idempotencyKey: string;
}
export type EntradaCadastro = Base &
  (
    | { tipo: 'contas'; nome: string; conta: TipoConta; entraNoCaixa: boolean; entraNaPosicao: boolean }
    | { tipo: 'cartoes'; nome: string; diaFechamento: number; diaVencimento: number; contaPagamentoId: string }
    | {
        tipo: 'compromissos'; descricao: string; valor: Centavos; recorrencia: 'mensal' | 'anual' | 'unica';
        diaVencimento: number; mesVencimento: number | null; inicio: DataCivil; fim: DataCivil | null;
      }
    | {
        tipo: 'dividas'; divida: 'rotativo' | 'cheque_especial' | 'emprestimo' | 'financiamento' | 'outro'; credor: string;
        taxa: Ppm | null; pagamentoPlanejado: Centavos | null; diaVencimento: number | null; prioridade: number; saldo: Centavos | null;
      }
    | {
        tipo: 'rendas'; renda: 'fixa' | 'pontual' | 'variavel'; descricao: string; valor: Centavos | null; piso: Centavos | null;
        dia: number | null; competencia: Competencia | null; inicio: DataCivil; fim: DataCivil | null; contaId: string;
      }
    | { tipo: 'saldos'; contaId: string | null; dividaId: string | null; valor: Centavos }
    | { tipo: 'arquivar'; alvo: 'conta' | 'cartao' | 'compromisso' | 'renda'; id: string }
  );

const uuid = z.uuid();
const dia = z.number().int().min(1).max(31);
const nome = z.string().trim().min(1).max(80);
const chave = z.uuid();

const esquemas = {
  contas: z.strictObject({
    idempotency_key: chave, nome, tipo: z.enum(['corrente', 'poupanca', 'dinheiro', 'reserva', 'investimento']),
    entra_no_caixa: z.boolean().optional(), entra_na_posicao: z.boolean().optional(),
  }),
  cartoes: z.strictObject({ idempotency_key: chave, nome, dia_fechamento: dia, dia_vencimento: dia, conta_pagamento_id: uuid }),
  compromissos: z.strictObject({
    idempotency_key: chave, descricao: z.string().trim().min(1).max(120), valor_texto: z.string(),
    recorrencia: z.enum(['mensal', 'anual', 'unica']), dia_vencimento: dia, mes_vencimento: z.number().int().min(1).max(12).optional(),
    inicio_texto: z.string().optional(), fim_texto: z.string().optional(),
  }),
  dividas: z.strictObject({
    idempotency_key: chave, tipo: z.enum(['rotativo', 'cheque_especial', 'emprestimo', 'financiamento', 'outro']), credor: nome,
    taxa_texto: z.string().optional(), pagamento_planejado_texto: z.string().optional(), dia_vencimento: dia.optional(),
    prioridade: z.number().int().min(0).max(1000).optional(), saldo_texto: z.string().optional(),
  }),
  rendas: z.strictObject({
    idempotency_key: chave, tipo: z.enum(['fixa', 'pontual', 'variavel']), descricao: z.string().trim().max(120).optional(),
    valor_texto: z.string().optional(), piso_texto: z.string().optional(), dia: dia.optional(), competencia_texto: z.string().optional(),
    conta_id: uuid, inicio_texto: z.string().optional(), fim_texto: z.string().optional(),
  }),
  saldos: z.strictObject({
    idempotency_key: chave, conta_id: uuid.optional(), divida_id: uuid.optional(), valor_texto: z.string(), negativo: z.boolean().optional(),
  }),
  arquivar: z.strictObject({ idempotency_key: chave, tipo: z.enum(['conta', 'cartao', 'compromisso', 'renda']), id: uuid }),
} as const;

const MENSAGENS_DE_CAMPO: Readonly<Record<string, string>> = {
  dia_fechamento: 'O dia de fechamento precisa estar entre 1 e 31.',
  dia_vencimento: 'O dia de vencimento precisa estar entre 1 e 31.',
  dia: 'O dia precisa estar entre 1 e 31.',
  idempotency_key: 'Falta a chave de idempotência (um UUID).',
  nome: 'Dê um nome de 1 a 80 caracteres.',
};

function falha(campo: string, mensagem: string): { ok: false; erro: ErroValidacao } {
  return { ok: false, erro: { campo, mensagem } };
}

function mensagemDoZod(issue: z.core.$ZodIssue): ErroValidacao {
  if (issue.code === 'unrecognized_keys') {
    const campo = issue.keys[0] ?? 'corpo';
    return { campo, mensagem: `O campo "${campo}" não é aceito.` };
  }
  const campo = String(issue.path[0] ?? 'corpo');
  return { campo, mensagem: MENSAGENS_DE_CAMPO[campo] ?? `Confira o campo "${campo}".` };
}

function lerDinheiro(campo: string, texto: string | undefined, obrigatorio: boolean, pergunta?: string): ResultadoValidacao<Centavos | null> {
  if (texto === undefined || texto.trim() === '') {
    return obrigatorio ? falha(campo, pergunta ?? 'Qual é o valor?') : { ok: true, valor: null };
  }
  const r = lerValorBR(texto);
  if (r.ok) return { ok: true, valor: r.valor };
  const mensagens = {
    impreciso: 'Preciso do valor exato. Qual é, certinho?',
    ambiguo: 'Não deu para ter certeza do valor. Escreva com vírgula, como 84,90.',
    invalido: 'Não entendi esse valor. Use algo como 84,90 ou 1.800.',
  } as const;
  return falha(campo, mensagens[r.erro]);
}

function lerData(campo: string, texto: string | undefined, hoje: DataCivil, padrao: DataCivil | null): ResultadoValidacao<DataCivil | null> {
  if (texto === undefined || texto.trim() === '') return { ok: true, valor: padrao };
  const r = lerDataTexto(texto, hoje, 'futuro');
  return r.ok ? { ok: true, valor: r.valor } : falha(campo, 'Não entendi essa data. Use dd/mm/aaaa.');
}

function lerDinheiroOuZero(campo: string, texto: string, negativo: boolean): ResultadoValidacao<Centavos> {
  if (/^\s*(r\$\s*)?0+([.,]0+)?\s*$/i.test(texto)) return { ok: true, valor: centavos(0) };
  const r = lerDinheiro(campo, texto, true);
  if (!r.ok) return r;
  return { ok: true, valor: centavos(negativo ? -(r.valor as number) : (r.valor as number)) };
}

export function validarCadastro(tipo: string, corpo: unknown, hoje: DataCivil): ResultadoValidacao<EntradaCadastro> {
  if (!(tipo in esquemas)) return falha('tipo', 'Tipo de cadastro desconhecido.');
  const esquema = esquemas[tipo as keyof typeof esquemas];
  const parsed = esquema.safeParse(corpo);
  if (!parsed.success) return { ok: false, erro: mensagemDoZod(parsed.error.issues[0] as z.core.$ZodIssue) };
  const e = parsed.data as unknown as { idempotency_key: string };
  const idempotencyKey = e.idempotency_key;

  switch (tipo as keyof typeof esquemas) {
    case 'contas': {
      const d = e as unknown as z.infer<typeof esquemas.contas>;
      const soPosicao = d.tipo === 'reserva' || d.tipo === 'investimento';
      return {
        ok: true,
        valor: {
          idempotencyKey, tipo: 'contas', nome: d.nome, conta: d.tipo,
          entraNoCaixa: d.entra_no_caixa ?? !soPosicao, entraNaPosicao: d.entra_na_posicao ?? true,
        },
      };
    }
    case 'cartoes': {
      const d = e as unknown as z.infer<typeof esquemas.cartoes>;
      return {
        ok: true,
        valor: { idempotencyKey, tipo: 'cartoes', nome: d.nome, diaFechamento: d.dia_fechamento, diaVencimento: d.dia_vencimento, contaPagamentoId: d.conta_pagamento_id },
      };
    }
    case 'compromissos': {
      const d = e as unknown as z.infer<typeof esquemas.compromissos>;
      const valor = lerDinheiro('valor_texto', d.valor_texto, true);
      if (!valor.ok) return valor;
      if (d.recorrencia === 'anual' && d.mes_vencimento === undefined) return falha('mes_vencimento', 'Em que mês vence todo ano?');
      const inicio = lerData('inicio_texto', d.inicio_texto, hoje, hoje);
      if (!inicio.ok) return inicio;
      const fim = lerData('fim_texto', d.fim_texto, hoje, null);
      if (!fim.ok) return fim;
      return {
        ok: true,
        valor: {
          idempotencyKey, tipo: 'compromissos', descricao: d.descricao, valor: valor.valor as Centavos, recorrencia: d.recorrencia,
          diaVencimento: d.dia_vencimento, mesVencimento: d.recorrencia === 'anual' ? (d.mes_vencimento ?? null) : null,
          inicio: inicio.valor as DataCivil, fim: fim.valor,
        },
      };
    }
    case 'dividas': {
      const d = e as unknown as z.infer<typeof esquemas.dividas>;
      let taxa: Ppm | null = null;
      if (d.taxa_texto !== undefined && d.taxa_texto.trim() !== '') {
        const t = lerJurosTexto(d.taxa_texto);
        if (!t.ok) return falha('taxa_texto', t.erro === 'periodo_nao_suportado' ? 'Por enquanto só entendo juros ao mês. Qual é a taxa mensal?' : 'Não entendi a taxa. Use algo como 14,5% ao mês.');
        taxa = t.valor;
      }
      const pagamento = lerDinheiro('pagamento_planejado_texto', d.pagamento_planejado_texto, false);
      if (!pagamento.ok) return pagamento;
      const saldo = lerDinheiro('saldo_texto', d.saldo_texto, false);
      if (!saldo.ok) return saldo;
      return {
        ok: true,
        valor: {
          idempotencyKey, tipo: 'dividas', divida: d.tipo, credor: d.credor, taxa, pagamentoPlanejado: pagamento.valor,
          diaVencimento: d.dia_vencimento ?? null, prioridade: d.prioridade ?? 0, saldo: saldo.valor,
        },
      };
    }
    case 'rendas': {
      const d = e as unknown as z.infer<typeof esquemas.rendas>;
      const inicio = lerData('inicio_texto', d.inicio_texto, hoje, hoje);
      if (!inicio.ok) return inicio;
      const fim = lerData('fim_texto', d.fim_texto, hoje, null);
      if (!fim.ok) return fim;
      const comum = { idempotencyKey, tipo: 'rendas' as const, renda: d.tipo, descricao: d.descricao ?? '', inicio: inicio.valor as DataCivil, fim: fim.valor, contaId: d.conta_id };
      if (d.tipo === 'variavel') {
        const piso = lerDinheiroOuZero('piso_texto', d.piso_texto ?? '', false);
        if (d.piso_texto === undefined || d.piso_texto.trim() === '') return falha('piso_texto', 'Qual o mínimo que você costuma receber?');
        if (!piso.ok) return piso;
        return { ok: true, valor: { ...comum, valor: null, piso: piso.valor, dia: null, competencia: null } };
      }
      const valor = lerDinheiro('valor_texto', d.valor_texto, true);
      if (!valor.ok) return valor;
      if (d.tipo === 'fixa') {
        if (d.dia === undefined) return falha('dia', 'Em que dia do mês você recebe?');
        return { ok: true, valor: { ...comum, valor: valor.valor, piso: null, dia: d.dia, competencia: null } };
      }
      const comp = /^\d{4}-\d{2}$/.test(d.competencia_texto ?? '') ? competencia(d.competencia_texto as string) : null;
      if (comp === null) return falha('competencia_texto', 'Em que mês você vai receber? (aaaa-mm)');
      return { ok: true, valor: { ...comum, valor: valor.valor, piso: null, dia: d.dia ?? null, competencia: comp } };
    }
    case 'saldos': {
      const d = e as unknown as z.infer<typeof esquemas.saldos>;
      if ((d.conta_id === undefined) === (d.divida_id === undefined)) return falha('conta_id', 'Informe a conta OU a dívida, não os dois.');
      const valor = lerDinheiroOuZero('valor_texto', d.valor_texto, d.negativo ?? false);
      if (!valor.ok) return valor;
      return { ok: true, valor: { idempotencyKey, tipo: 'saldos', contaId: d.conta_id ?? null, dividaId: d.divida_id ?? null, valor: valor.valor } };
    }
    case 'arquivar': {
      const d = e as unknown as z.infer<typeof esquemas.arquivar>;
      return { ok: true, valor: { idempotencyKey, tipo: 'arquivar', alvo: d.tipo, id: d.id } };
    }
  }
}
