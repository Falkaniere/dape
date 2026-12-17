import { ppm } from '../tipos/marcas.js';
import type { Ppm } from '../tipos/marcas.js';
import { falha, ok } from '../tipos/resultado.js';
import type { Resultado } from '../tipos/resultado.js';

type ErroJuros = 'periodo_nao_suportado' | 'invalido';

const SEM_JUROS = /^(sem juros|0\s*juros)$/;
const PERCENTUAL = /^(\d+)(?:[.,](\d{1,4}))?\s*(?:%|por cento)\s*(.*)$/;
const PERIODO_MENSAL = /^(?:ao m[eê]s|a\.?\s?m\.?|mensal|por m[eê]s)$/;
const PERIODO_ANUAL = /^(?:ao ano|a\.?\s?a\.?|anual|por ano)$/;

/** Lê "2% ao mês" → ppm. Só o período mensal é suportado; o resto é erro explícito. */
export function lerJurosTexto(texto: string): Resultado<Ppm | null, ErroJuros> {
  const t = texto.trim().toLowerCase();
  if (SEM_JUROS.test(t)) return ok(null);

  const m = PERCENTUAL.exec(t);
  if (!m) return falha('invalido');
  const periodo = (m[3] ?? '').trim();
  if (PERIODO_ANUAL.test(periodo)) return falha('periodo_nao_suportado');
  if (!PERIODO_MENSAL.test(periodo)) return falha('invalido');

  const valor = Number(m[1]) * 10_000 + Number((m[2] ?? '').padEnd(4, '0'));
  return ok(valor === 0 ? null : ppm(valor));
}
