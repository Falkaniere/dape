import { centavos, formatarBR, formatarDataBR, dataCivil } from '@dape/core';
import type { PropostaDaConversa } from '../../portas/repositorio-conversas';
import { esquemaDadosProposta } from '../../validacao/entrada-lancamento';

export interface CartaoDaProposta {
  id: string;
  mensagemId: string;
  status: PropostaDaConversa['status'];
  lancamentoId: string | null;
  descricao: string;
  /** "R$ 84,90" (parcelado: o valor total). `null` quando a proposta ainda não tem valor. */
  valor: string | null;
  parcelas: number;
  data: string | null;
  meio: string | null;
}

/** O cartão é desenhado a partir da proposta gravada no banco, nunca do texto da IA. Dados ilegíveis → `null`. */
export function cartaoDaProposta(p: PropostaDaConversa, nomesDosMeios: ReadonlyMap<string, string>): CartaoDaProposta | null {
  const dados = esquemaDadosProposta.safeParse(p.dados);
  if (!dados.success || dados.data.kind !== 'lancamento') return null;
  const d = dados.data;
  const total = d.valorTotal ?? d.valor;
  return {
    id: p.id,
    mensagemId: p.mensagemId,
    status: p.status,
    lancamentoId: p.lancamentoId,
    descricao: d.descricao,
    valor: total === null ? null : formatarBR(centavos(total)),
    parcelas: d.parcelas,
    data: d.data === null ? null : formatarDataBR(dataCivil(d.data)),
    meio: d.meioId === null ? null : (nomesDosMeios.get(d.meioId) ?? null),
  };
}
