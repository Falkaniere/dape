import { parseDateText } from '../calendar/parse-date-text';
import { parseValueBR } from '../money/parse-value-br';
import { cents, period, ppm } from '../types/brands';
import type { Cents, Period, DateCivil, Ppm } from '../types/brands';

export type NumberCanonical =
  | { type: 'value'; cents: Cents }
  | { type: 'integer'; n: number }
  | { type: 'percent'; ppm: Ppm }
  | { type: 'date'; date: DateCivil }
  | { type: 'period'; c: Period };

export const MONTHS_NAMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
] as const;

const DEFAULT_MONTHS = 'janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';
const NOT_LETTER_NOR_DIGIT = '(?![\\p{L}\\d])';
const WITHOUT_LETTER_BEFORE = '(?<![\\p{L}\\d])';

/** A single pass in order of appearance; each alternative consumes the fragment so it does not become another number. */
const TOKENS = new RegExp(
  `(?<comp>(?<month>${DEFAULT_MONTHS})(?:\\s+de\\s+|/)(?<year>\\d{4}))` +
    `|(?<date>${WITHOUT_LETTER_BEFORE}\\d{1,2}/\\d{1,2}(?:/\\d{4}|/\\d{2})?${NOT_LETTER_NOR_DIGIT})` +
    `|(?<pct>\\d+(?:[.,]\\d+)?)\\s*%` +
    `|(?<parc>${WITHOUT_LETTER_BEFORE}\\d+)\\s*(?:x|vezes|parcelas?)${NOT_LETTER_NOR_DIGIT}` +
    `|R\\$\\s*(?<rs>\\d[\\d.,]*\\d|\\d)(?<rsmil>\\s*mil${NOT_LETTER_NOR_DIGIT})?` +
    `|(?<solto>${WITHOUT_LETTER_BEFORE}(?:\\d[\\d.,]*\\d|\\d)(?<soltomil>\\s*mil${NOT_LETTER_NOR_DIGIT})?)`,
  'giu',
);

function monthIndex(name: string): number {
  const normal = name.toLowerCase().replace('marco', 'março');
  return MONTHS_NAMES.indexOf(normal as (typeof MONTHS_NAMES)[number]) + 1;
}

/** Value in cents of a numeric fragment; tolerates "84.90" (decimal point) and zero, which `parseValueBR` refuses. */
function excerptValue(excerpt: string): Cents | null {
  if (/^0+(?:[.,]0+)?$/.test(excerpt.replace(/\s*mil$/i, ''))) return cents(0);
  const read = parseValueBR(excerpt);
  if (read.ok) return read.value;
  if (read.error !== 'ambiguous') return null;
  const [integer = '', fraction = ''] = excerpt.split('.');
  return cents(Number(integer) * 100 + Number(fraction.padEnd(2, '0')));
}

function excerptPercent(excerpt: string): Ppm | null {
  const m = /^(\d+)(?:[.,](\d+))?$/.exec(excerpt);
  if (!m) return null;
  return ppm(Number(m[1]) * 10_000 + Number((m[2] ?? '').slice(0, 4).padEnd(4, '0')));
}

/**
 * Extracts the numbers from free text, in order of appearance.
 * 'R$ 84,90' e '84,90' → valor 8490; '10x' → inteiro 10; '2%' → percentual 20000 ppm; '12/03' → data;
 * 'maio de 2027' → period. A bare whole number produces 'integer' and 'value' (n × 100). The sign is ignored.
 */
export function numbersCanonical(text: string, today: DateCivil): NumberCanonical[] {
  const numbers: NumberCanonical[] = [];
  for (const m of text.matchAll(TOKENS)) {
    const g = m.groups ?? {};
    if (g['comp'] !== undefined) {
      const month = monthIndex(g['month'] as string);
      numbers.push({ type: 'period', c: period(`${g['year'] as string}-${String(month).padStart(2, '0')}`) });
    } else if (g['date'] !== undefined) {
      const date = parseDateText(g['date'], today, 'past');
      if (date.ok) numbers.push({ type: 'date', date: date.value });
    } else if (g['pct'] !== undefined) {
      const p = excerptPercent(g['pct']);
      if (p !== null) numbers.push({ type: 'percent', ppm: p });
    } else if (g['parc'] !== undefined) {
      numbers.push({ type: 'integer', n: Number(g['parc']) });
    } else if (g['rs'] !== undefined) {
      const v = excerptValue(g['rsmil'] === undefined ? g['rs'] : `${g['rs']} mil`);
      if (v !== null) numbers.push({ type: 'value', cents: v });
    } else if (g['solto'] !== undefined) {
      const excerpt = g['solto'].trim();
      const v = excerptValue(excerpt);
      if (v !== null) numbers.push({ type: 'value', cents: v });
      if (/^\d+(?:\.\d{3})*$/.test(excerpt)) numbers.push({ type: 'integer', n: Number(excerpt.replaceAll('.', '')) });
    }
  }
  return numbers;
}

/** Canonical comparison. The only crossing allowed: integer n ≡ value n × 100 (a bare number written without "R$"). */
export function sameNumber(a: NumberCanonical, b: NumberCanonical): boolean {
  if (a.type === 'integer' && b.type === 'value') return a.n * 100 === b.cents;
  if (a.type === 'value' && b.type === 'integer') return b.n * 100 === a.cents;
  if (a.type !== b.type) return false;
  switch (a.type) {
    case 'value':
      return a.cents === (b as typeof a).cents;
    case 'integer':
      return a.n === (b as typeof a).n;
    case 'percent':
      return a.ppm === (b as typeof a).ppm;
    case 'date':
      return a.date === (b as typeof a).date;
    case 'period':
      return a.c === (b as typeof a).c;
  }
}
