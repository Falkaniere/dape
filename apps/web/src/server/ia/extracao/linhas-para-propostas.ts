import { formatarBR, lerValorBR } from '@dape/core';
import type { EntradaLancamento } from '../../validacao/entrada-lancamento';
import type { Extracao, LinhaExtraida } from './schema-extracao';

export interface LinhaParaProposta {
  entrada: EntradaLancamento;
  parcelaDoDocumento: { numero: number; total: number } | null;
}

const PARCELA = /(\d{1,3})\s*(?:\/|de)\s*(\d{1,3})/i;

/** "PARC 03/10", "3 de 10" → { numero: 3, total: 10 }. Inconsistente (0, ou número > total) → null. */
export function lerParcelaDoDocumento(texto: string | null): { numero: number; total: number } | null {
  if (texto === null) return null;
  const m = PARCELA.exec(texto);
  if (!m) return null;
  const [numero, total] = [Number(m[1]), Number(m[2])];
  return numero >= 1 && total >= 2 && numero <= total ? { numero, total } : null;
}

function tipoDaLinha(natureza: LinhaExtraida['natureza'], tipoDocumento: Extracao['tipo_documento']): EntradaLancamento['tipo'] {
  if (natureza !== 'credito') return 'despesa';
  return tipoDocumento === 'fatura_cartao' ? 'estorno' : 'receita';
}

/** Cada linha vira a MESMA entrada do formulário e da IA (`EntradaLancamento`); quem interpreta é `criarProposta` (core). */
export function linhasParaEntradas(extracao: Extracao, meioId: string | null): LinhaParaProposta[] {
  return extracao.linhas.map((l) => ({
    entrada: {
      tipo: tipoDaLinha(l.natureza, extracao.tipo_documento),
      valor_texto: l.valor_texto,
      descricao: l.descricao,
      data_texto: l.data_texto,
      meio_id: meioId,
      destino_id: null,
      parcelas_texto: null,
      juros_texto: null,
      categoria: null,
      estorna_lancamento_id: null,
      vinculo_id: null,
      terceiro_apelido: null,
    },
    parcelaDoDocumento: lerParcelaDoDocumento(l.parcela_texto),
  }));
}

export type Conciliacao =
  | { tipo: 'sem_total' }
  | { tipo: 'conciliado'; total: string }
  | { tipo: 'diferenca'; total: string; soma: string; diferenca: string; aviso: string };

/** Soma das linhas legíveis (crédito subtrai) contra o `total_texto` do documento. A conta e o texto vêm do código. */
export function conciliarLote(extracao: Extracao): Conciliacao {
  const total = extracao.total_texto === null ? null : lerValorBR(extracao.total_texto);
  if (total === null || !total.ok) return { tipo: 'sem_total' };
  let soma = 0;
  let ilegiveis = 0;
  for (const l of extracao.linhas) {
    const v = lerValorBR(l.valor_texto);
    if (!v.ok) {
      ilegiveis++;
      continue;
    }
    soma += l.natureza === 'credito' ? -v.valor : v.valor;
  }
  const diferenca = total.valor - soma;
  if (diferenca === 0 && ilegiveis === 0) return { tipo: 'conciliado', total: formatarBR(total.valor) };
  const real = formatarBR(Math.abs(diferenca) as typeof total.valor);
  const aviso = ilegiveis > 0
    ? `A soma das linhas lidas não fecha com o total do documento (${formatarBR(total.valor)}); ${ilegiveis} linha(s) sem valor legível. Confira antes de confirmar.`
    : `A soma das linhas não fecha com o total do documento: faltam ou sobram ${real}. Confira antes de confirmar.`;
  return { tipo: 'diferenca', total: formatarBR(total.valor), soma: formatarBR(Math.abs(soma) as typeof total.valor), diferenca: diferenca < 0 ? `-${real}` : real, aviso };
}
