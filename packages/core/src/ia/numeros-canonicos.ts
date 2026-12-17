import { lerDataTexto } from '../calendario/ler-data-texto.js';
import { lerValorBR } from '../dinheiro/ler-valor-br.js';
import { centavos, competencia, ppm } from '../tipos/marcas.js';
import type { Centavos, Competencia, DataCivil, Ppm } from '../tipos/marcas.js';

export type NumeroCanonico =
  | { tipo: 'valor'; centavos: Centavos }
  | { tipo: 'inteiro'; n: number }
  | { tipo: 'percentual'; ppm: Ppm }
  | { tipo: 'data'; data: DataCivil }
  | { tipo: 'competencia'; c: Competencia };

export const NOMES_DOS_MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
] as const;

const PADRAO_MESES = 'janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';
const NAO_LETRA_NEM_DIGITO = '(?![\\p{L}\\d])';
const SEM_LETRA_ANTES = '(?<![\\p{L}\\d])';

/** Uma única passada em ordem de aparição; cada alternativa consome o trecho para não virar outro número. */
const TOKENS = new RegExp(
  `(?<comp>(?<mes>${PADRAO_MESES})(?:\\s+de\\s+|/)(?<ano>\\d{4}))` +
    `|(?<data>${SEM_LETRA_ANTES}\\d{1,2}/\\d{1,2}(?:/\\d{4}|/\\d{2})?${NAO_LETRA_NEM_DIGITO})` +
    `|(?<pct>\\d+(?:[.,]\\d+)?)\\s*%` +
    `|(?<parc>${SEM_LETRA_ANTES}\\d+)\\s*(?:x|vezes|parcelas?)${NAO_LETRA_NEM_DIGITO}` +
    `|R\\$\\s*(?<rs>\\d[\\d.,]*\\d|\\d)(?<rsmil>\\s*mil${NAO_LETRA_NEM_DIGITO})?` +
    `|(?<solto>${SEM_LETRA_ANTES}(?:\\d[\\d.,]*\\d|\\d)(?<soltomil>\\s*mil${NAO_LETRA_NEM_DIGITO})?)`,
  'giu',
);

function indiceDoMes(nome: string): number {
  const normal = nome.toLowerCase().replace('marco', 'março');
  return NOMES_DOS_MESES.indexOf(normal as (typeof NOMES_DOS_MESES)[number]) + 1;
}

/** Valor em centavos de um trecho numérico; tolera "84.90" (ponto decimal) e zero, que `lerValorBR` recusa. */
function valorDoTrecho(trecho: string): Centavos | null {
  if (/^0+(?:[.,]0+)?$/.test(trecho.replace(/\s*mil$/i, ''))) return centavos(0);
  const lido = lerValorBR(trecho);
  if (lido.ok) return lido.valor;
  if (lido.erro !== 'ambiguo') return null;
  const [inteiro = '', fracao = ''] = trecho.split('.');
  return centavos(Number(inteiro) * 100 + Number(fracao.padEnd(2, '0')));
}

function percentualDoTrecho(trecho: string): Ppm | null {
  const m = /^(\d+)(?:[.,](\d+))?$/.exec(trecho);
  if (!m) return null;
  return ppm(Number(m[1]) * 10_000 + Number((m[2] ?? '').slice(0, 4).padEnd(4, '0')));
}

/**
 * Extrai os números do texto livre, em ordem de aparição.
 * 'R$ 84,90' e '84,90' → valor 8490; '10x' → inteiro 10; '2%' → percentual 20000 ppm; '12/03' → data;
 * 'maio de 2027' → competência. Número solto inteiro gera 'inteiro' e 'valor' (n × 100). Sinal é ignorado.
 */
export function numerosCanonicos(texto: string, hoje: DataCivil): NumeroCanonico[] {
  const numeros: NumeroCanonico[] = [];
  for (const m of texto.matchAll(TOKENS)) {
    const g = m.groups ?? {};
    if (g['comp'] !== undefined) {
      const mes = indiceDoMes(g['mes'] as string);
      numeros.push({ tipo: 'competencia', c: competencia(`${g['ano'] as string}-${String(mes).padStart(2, '0')}`) });
    } else if (g['data'] !== undefined) {
      const data = lerDataTexto(g['data'], hoje, 'passado');
      if (data.ok) numeros.push({ tipo: 'data', data: data.valor });
    } else if (g['pct'] !== undefined) {
      const p = percentualDoTrecho(g['pct']);
      if (p !== null) numeros.push({ tipo: 'percentual', ppm: p });
    } else if (g['parc'] !== undefined) {
      numeros.push({ tipo: 'inteiro', n: Number(g['parc']) });
    } else if (g['rs'] !== undefined) {
      const v = valorDoTrecho(g['rsmil'] === undefined ? g['rs'] : `${g['rs']} mil`);
      if (v !== null) numeros.push({ tipo: 'valor', centavos: v });
    } else if (g['solto'] !== undefined) {
      const trecho = g['solto'].trim();
      const v = valorDoTrecho(trecho);
      if (v !== null) numeros.push({ tipo: 'valor', centavos: v });
      if (/^\d+(?:\.\d{3})*$/.test(trecho)) numeros.push({ tipo: 'inteiro', n: Number(trecho.replaceAll('.', '')) });
    }
  }
  return numeros;
}

/** Comparação canônica. Único cruzamento permitido: inteiro n ≡ valor n × 100 (número solto escrito sem "R$"). */
export function mesmoNumero(a: NumeroCanonico, b: NumeroCanonico): boolean {
  if (a.tipo === 'inteiro' && b.tipo === 'valor') return a.n * 100 === b.centavos;
  if (a.tipo === 'valor' && b.tipo === 'inteiro') return b.n * 100 === a.centavos;
  if (a.tipo !== b.tipo) return false;
  switch (a.tipo) {
    case 'valor':
      return a.centavos === (b as typeof a).centavos;
    case 'inteiro':
      return a.n === (b as typeof a).n;
    case 'percentual':
      return a.ppm === (b as typeof a).ppm;
    case 'data':
      return a.data === (b as typeof a).data;
    case 'competencia':
      return a.c === (b as typeof a).c;
  }
}
