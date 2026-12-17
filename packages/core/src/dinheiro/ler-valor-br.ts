import { centavos } from '../tipos/marcas.js';
import type { Centavos } from '../tipos/marcas.js';
import { falha, ok } from '../tipos/resultado.js';
import type { Resultado } from '../tipos/resultado.js';

export type ErroLeituraValor = 'impreciso' | 'ambiguo' | 'invalido';

const IMPRECISO = /(?:^|\s)(?:uns|umas|cerca de|mais ou menos|quase|aproximadamente)(?:\s|$)|~/;
const MILHAR_AGRUPADO = /^\d{1,3}(?:\.\d{3})+$/;
const DECIMAL_COM_PONTO = /^\d+\.\d{1,2}$/;

/** Converte "123" + "5" (fração de 1–2 dígitos) em centavos, por inteiros. */
function paraCentavos(inteiro: string, fracao: string): bigint {
  return BigInt(inteiro) * 100n + BigInt(fracao.padEnd(2, '0'));
}

type Leitura = Resultado<bigint, 'ambiguo' | 'invalido'>;

function lerNumero(t: string): Leitura {
  if (!/^[\d.,]+$/.test(t)) return falha('invalido');
  const virgulas = t.split(',').length - 1;
  if (virgulas > 1) return falha('invalido');

  if (virgulas === 1) {
    const [parteInteira = '', fracao = ''] = t.split(',');
    if (!/^\d{1,2}$/.test(fracao)) return falha('invalido');
    const inteiro = parteInteira.includes('.')
      ? MILHAR_AGRUPADO.test(parteInteira)
        ? parteInteira.replaceAll('.', '')
        : null
      : /^\d+$/.test(parteInteira)
        ? parteInteira
        : null;
    return inteiro === null ? falha('invalido') : ok(paraCentavos(inteiro, fracao));
  }

  if (!t.includes('.')) return /^\d+$/.test(t) ? ok(paraCentavos(t, '')) : falha('invalido');
  if (MILHAR_AGRUPADO.test(t)) return ok(paraCentavos(t.replaceAll('.', ''), ''));
  if (DECIMAL_COM_PONTO.test(t)) return falha('ambiguo');
  return falha('invalido');
}

/** Lê um valor em reais escrito em português do Brasil. Só aceita valores > 0. Sem ponto flutuante. */
export function lerValorBR(texto: string): Resultado<Centavos, ErroLeituraValor> {
  const bruto = texto.trim().toLowerCase();
  if (IMPRECISO.test(bruto)) return falha('impreciso');

  let t = bruto.replace(/^r\$\s*/, '');
  let multiplicador = 1n;
  const mil = /^(.+?)\s*mil$/.exec(t);
  if (mil?.[1] !== undefined) {
    t = mil[1].trim();
    multiplicador = 1000n;
  }

  const leitura = lerNumero(t);
  if (!leitura.ok) return falha(leitura.erro);

  const total = leitura.valor * multiplicador;
  if (total <= 0n || total > BigInt(Number.MAX_SAFE_INTEGER)) return falha('invalido');
  return ok(centavos(Number(total)));
}
