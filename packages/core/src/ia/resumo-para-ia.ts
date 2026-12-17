import { formatarBR } from '../dinheiro/formatar-br.js';
import { centavos } from '../tipos/marcas.js';
import type { Competencia, DataCivil } from '../tipos/marcas.js';
import type { Projecao } from '../projecao/projetar.js';
import type { simularCompra } from '../projecao/simular-compra.js';
import { NOMES_DOS_MESES, numerosCanonicos } from './numeros-canonicos.js';
import type { NumeroCanonico } from './numeros-canonicos.js';

/** 'maio de 2027'. */
export function mesPorExtenso(c: Competencia): string {
  return `${NOMES_DOS_MESES[Number(c.slice(5, 7)) - 1] as string} de ${c.slice(0, 4)}`;
}

const LIMITE_DE_MESES_LISTADOS = 6;

function listaDeMeses(meses: readonly Competencia[]): string {
  const mostrados = meses.slice(0, LIMITE_DE_MESES_LISTADOS).map(mesPorExtenso);
  const resto = meses.length - mostrados.length;
  return resto > 0 ? `${mostrados.join(', ')} e mais ${resto}` : mostrados.join(', ');
}

function comNumeros(texto: string, hoje: DataCivil): { texto: string; numeros: NumeroCanonico[] } {
  return { texto, numeros: numerosCanonicos(texto, hoje) };
}

/** Frases curtas em PT-BR; todo número vem do código. `numeros` = exatamente os números presentes em `texto`. */
export function resumoProjecao(p: Projecao, hoje: DataCivil): { texto: string; numeros: NumeroCanonico[] } {
  if (p.tipo === 'incompleta') {
    return comNumeros(`Faltam dados para calcular: ${p.pendencias.map((x) => x.descricao).join(' ')}`, hoje);
  }
  const frases: string[] = [];
  if (p.mesSaida !== null) frases.push(`Você sai do buraco em ${mesPorExtenso(p.mesSaida)}.`);
  else if (p.motivoSemSaida === 'divida_cresce') frases.push('Com esse ritmo a dívida cresce, então não existe mês de saída.');
  else frases.push('Neste ritmo, a saída fica além do horizonte calculado.');

  const primeiro = p.degraus[0];
  if (primeiro) {
    frases.push(
      `No fim de ${mesPorExtenso(primeiro.competencia)}, a posição é ${formatarBR(primeiro.posicaoFimMes)} e o caixa é ${formatarBR(primeiro.caixaFimMes)}.`,
    );
  }
  const negativos = p.degraus.filter((d) => d.caixaFimMes < 0).map((d) => d.competencia);
  if (negativos.length > 0) frases.push(`O caixa fica negativo em ${listaDeMeses(negativos)}.`);
  return comNumeros(frases.join(' '), hoje);
}

/** Antes e depois da compra simulada; a conta vem de `simularCompra`. */
export function resumoSimulacao(
  r: ReturnType<typeof simularCompra>,
  hoje: DataCivil,
): { texto: string; numeros: NumeroCanonico[] } {
  if (!r.ok) return comNumeros('Faltam dados para simular esta compra.', hoje);
  const { antes, depois, deltaMeses } = r.valor;
  const frases: string[] = [];
  if (antes.mesSaida !== null) frases.push(`Hoje você sai do buraco em ${mesPorExtenso(antes.mesSaida)}.`);
  else frases.push('Hoje não há mês de saída no horizonte calculado.');
  if (depois.mesSaida !== null) {
    const atraso = deltaMeses === null ? '' : deltaMeses === 0 ? ' (o mesmo mês)' : ` (${deltaMeses} ${Math.abs(deltaMeses) === 1 ? 'mês' : 'meses'} ${deltaMeses > 0 ? 'depois' : 'antes'})`;
    frases.push(`Com essa compra, você sai em ${mesPorExtenso(depois.mesSaida)}${atraso}.`);
  } else {
    frases.push('Com essa compra, não há mês de saída no horizonte calculado.');
  }
  if (depois.gastoDiarioMaximoParaMesSaida !== null && antes.mesSaida !== null) {
    frases.push(
      `Para continuar saindo em ${mesPorExtenso(antes.mesSaida)}, gaste no máximo ${formatarBR(centavos(depois.gastoDiarioMaximoParaMesSaida))} por dia.`,
    );
  }
  const novos = depois.mesesCaixaNegativo.filter((m) => !antes.mesesCaixaNegativo.includes(m));
  if (novos.length > 0) frases.push(`Com a compra, o caixa fica negativo em ${listaDeMeses(novos)}.`);
  return comNumeros(frases.join(' '), hoje);
}
