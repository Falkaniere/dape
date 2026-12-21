import { parseDateText } from '../calendar/parse-date-text';
import { parseBrlAmount } from '../money/parse-brl-amount';
import { cents, referenceMonth, ppm } from '../types/brands';
import type { Cents, ReferenceMonth, CivilDate, Ppm } from '../types/brands';

export type CanonicalNumber =
  | { type: 'amount'; cents: Cents }
  | { type: 'integer'; n: number }
  | { type: 'percentage'; ppm: Ppm }
  | { type: 'date'; date: CivilDate }
  | { type: 'referenceMonth'; c: ReferenceMonth };

export const MONTH_NAMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
] as const;

const MONTHS_PATTERN = 'janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro';
const NOT_LETTER_OR_DIGIT = '(?![\\p{L}\\d])';
const WITHOUT_LETTER_BEFORE = '(?<![\\p{L}\\d])';

/** A single pass in order of appearance; each alternative consumes its span so it does not become another number. */
const TOKENS = new RegExp(
  `(?<monthYear>(?<month>${MONTHS_PATTERN})(?:\\s+de\\s+|/)(?<year>\\d{4}))` +
    `|(?<date>${WITHOUT_LETTER_BEFORE}\\d{1,2}/\\d{1,2}(?:/\\d{4}|/\\d{2})?${NOT_LETTER_OR_DIGIT})` +
    `|(?<pct>\\d+(?:[.,]\\d+)?)\\s*%` +
    `|(?<installment>${WITHOUT_LETTER_BEFORE}\\d+)\\s*(?:x|vezes|parcelas?)${NOT_LETTER_OR_DIGIT}` +
    `|R\\$\\s*(?<brl>\\d[\\d.,]*\\d|\\d)(?<brlThousand>\\s*mil${NOT_LETTER_OR_DIGIT})?` +
    `|(?<bare>${WITHOUT_LETTER_BEFORE}(?:\\d[\\d.,]*\\d|\\d)(?<bareThousand>\\s*mil${NOT_LETTER_OR_DIGIT})?)`,
  'giu',
);

function monthIndex(name: string): number {
  const normal = name.toLowerCase().replace('marco', 'março');
  return MONTH_NAMES.indexOf(normal as (typeof MONTH_NAMES)[number]) + 1;
}

/** Amount in cents of a numeric snippet; tolerates "84.90" (decimal point) and zero, which `parseBrlAmount` refuses. */
function snippetAmount(snippet: string): Cents | null {
  if (/^0+(?:[.,]0+)?$/.test(snippet.replace(/\s*mil$/i, ''))) return cents(0);
  const read = parseBrlAmount(snippet);
  if (read.ok) return read.value;
  if (read.error !== 'ambiguous') return null;
  const [integer = '', fraction = ''] = snippet.split('.');
  return cents(Number(integer) * 100 + Number(fraction.padEnd(2, '0')));
}

function snippetPercentage(snippet: string): Ppm | null {
  const m = /^(\d+)(?:[.,](\d+))?$/.exec(snippet);
  if (!m) return null;
  return ppm(Number(m[1]) * 10_000 + Number((m[2] ?? '').slice(0, 4).padEnd(4, '0')));
}

/**
 * Extracts the numbers from free text, in order of appearance.
 * 'R$ 84,90' e '84,90' → valor 8490; '10x' → inteiro 10; '2%' → percentual 20000 ppm; '12/03' → data;
 * 'maio de 2027' → reference month. A bare integer yields 'integer' and 'amount' (n × 100). The sign is ignored.
 */
export function canonicalNumbers(text: string, today: CivilDate): CanonicalNumber[] {
  const numbers: CanonicalNumber[] = [];
  for (const m of text.matchAll(TOKENS)) {
    const g = m.groups ?? {};
    if (g['monthYear'] !== undefined) {
      const month = monthIndex(g['month'] as string);
      numbers.push({ type: 'referenceMonth', c: referenceMonth(`${g['year'] as string}-${String(month).padStart(2, '0')}`) });
    } else if (g['date'] !== undefined) {
      const date = parseDateText(g['date'], today, 'past');
      if (date.ok) numbers.push({ type: 'date', date: date.value });
    } else if (g['pct'] !== undefined) {
      const p = snippetPercentage(g['pct']);
      if (p !== null) numbers.push({ type: 'percentage', ppm: p });
    } else if (g['installment'] !== undefined) {
      numbers.push({ type: 'integer', n: Number(g['installment']) });
    } else if (g['brl'] !== undefined) {
      const v = snippetAmount(g['brlThousand'] === undefined ? g['brl'] : `${g['brl']} mil`);
      if (v !== null) numbers.push({ type: 'amount', cents: v });
    } else if (g['bare'] !== undefined) {
      const snippet = g['bare'].trim();
      const v = snippetAmount(snippet);
      if (v !== null) numbers.push({ type: 'amount', cents: v });
      if (/^\d+(?:\.\d{3})*$/.test(snippet)) numbers.push({ type: 'integer', n: Number(snippet.replaceAll('.', '')) });
    }
  }
  return numbers;
}

/** Canonical comparison. The only crossing allowed: integer n ≡ amount n × 100 (a bare number written without "R$"). */
export function sameNumber(a: CanonicalNumber, b: CanonicalNumber): boolean {
  if (a.type === 'integer' && b.type === 'amount') return a.n * 100 === b.cents;
  if (a.type === 'amount' && b.type === 'integer') return b.n * 100 === a.cents;
  if (a.type !== b.type) return false;
  switch (a.type) {
    case 'amount':
      return a.cents === (b as typeof a).cents;
    case 'integer':
      return a.n === (b as typeof a).n;
    case 'percentage':
      return a.ppm === (b as typeof a).ppm;
    case 'date':
      return a.date === (b as typeof a).date;
    case 'referenceMonth':
      return a.c === (b as typeof a).c;
  }
}
