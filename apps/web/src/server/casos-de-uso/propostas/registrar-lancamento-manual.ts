import type { Tx } from '../../portas/executor-transacional';
import type { EntradaLancamento } from '../../validacao/entrada-lancamento';
import { confirmarProposta } from './confirmar-proposta';
import type { DependenciasDeConfirmacao } from './confirmar-proposta';
import { criarProposta } from './criar-proposta';
import type { SaidaProposta } from './criar-proposta';

export type ResultadoManual =
  | { tipo: 'criado'; lancamentoId: string; resumo: string; efeitos: string[] }
  | { tipo: 'faltando'; faltando: SaidaProposta['faltando']; resumo: string }
  | { tipo: 'duplicata'; suspeitas: string[] }
  | { tipo: 'indisponivel' };

/**
 * Formulário manual: usa a MESMA entrada da IA (`EntradaLancamento`), cria a proposta e confirma em seguida.
 * Não importa nada de `ia/` (a rota manual funciona sem IA, e isso é testado).
 */
export async function registrarLancamentoManual(
  dep: DependenciasDeConfirmacao,
  tx: Tx,
  entrada: EntradaLancamento,
  opcoes: { confirmarMesmoAssim: boolean },
): Promise<ResultadoManual> {
  const proposta = await criarProposta({ repo: dep.propostas, snapshot: dep.snapshot, relogio: dep.relogio, ids: dep.ids }, tx, entrada, 'manual');
  if (proposta.status === 'precisa_de_dados') return { tipo: 'faltando', faltando: proposta.faltando, resumo: proposta.resumo };
  const r = await confirmarProposta(dep, tx, proposta.proposta_id, opcoes);
  switch (r.tipo) {
    case 'confirmada':
    case 'ja_confirmada':
      return { tipo: 'criado', lancamentoId: r.lancamentoId, resumo: proposta.resumo, efeitos: proposta.efeitos };
    case 'duplicata':
      return { tipo: 'duplicata', suspeitas: r.suspeitas };
    default:
      return { tipo: 'indisponivel' };
  }
}
