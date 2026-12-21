import { cents } from '../types/brands';
import type { Cents } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';

export type AmountParseError = 'imprecise' | 'ambiguous' | 'invalid';

const IMPRECISE = /(?:^|\s)(?:uns|umas|cerca de|mais ou menos|quase|aproximadamente)(?:\s|$)|~/;
const GROUPED_THOUSANDS = /^\d{1,3}(?:\.\d{3})+$/;
const DECIMAL_WITH_POINT = /^\d+\.\d{1,2}$/;

/** Converts "123" + "5" (fraction of 1–2 digits) into cents, using integers. */
function toCents(integer: string, fraction: string): bigint {
  return BigInt(integer) * 100n + BigInt(fraction.padEnd(2, '0'));
}

type Reading = Result<bigint, 'ambiguous' | 'invalid'>;

function parseNumber(t: string): Reading {
  if (!/^[\d.,]+$/.test(t)) return failure('invalid');
  const commas = t.split(',').length - 1;
  if (commas > 1) return failure('invalid');

  if (commas === 1) {
    const [wholePart = '', fraction = ''] = t.split(',');
    if (!/^\d{1,2}$/.test(fraction)) return failure('invalid');
    const integer = wholePart.includes('.')
      ? GROUPED_THOUSANDS.test(wholePart)
        ? wholePart.replaceAll('.', '')
        : null
      : /^\d+$/.test(wholePart)
        ? wholePart
        : null;
    return integer === null ? failure('invalid') : ok(toCents(integer, fraction));
  }

  if (!t.includes('.')) return /^\d+$/.test(t) ? ok(toCents(t, '')) : failure('invalid');
  if (GROUPED_THOUSANDS.test(t)) return ok(toCents(t.replaceAll('.', ''), ''));
  if (DECIMAL_WITH_POINT.test(t)) return failure('ambiguous');
  return failure('invalid');
}

/** Reads an amount in reais written in Brazilian Portuguese. Only accepts values > 0. No floating point. */
export function parseBrlAmount(text: string): Result<Cents, AmountParseError> {
  const raw = text.trim().toLowerCase();
  if (IMPRECISE.test(raw)) return failure('imprecise');

  let t = raw.replace(/^r\$\s*/, '');
  let multiplier = 1n;
  const mil = /^(.+?)\s*mil$/.exec(t);
  if (mil?.[1] !== undefined) {
    t = mil[1].trim();
    multiplier = 1000n;
  }

  const reading = parseNumber(t);
  if (!reading.ok) return failure(reading.error);

  const total = reading.value * multiplier;
  if (total <= 0n || total > BigInt(Number.MAX_SAFE_INTEGER)) return failure('invalid');
  return ok(cents(Number(total)));
}
