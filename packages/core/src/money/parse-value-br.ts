import { cents } from '../types/brands';
import type { Cents } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';

export type ErrorReadingValue = 'imprecise' | 'ambiguous' | 'invalid';

const Imprecise = /(?:^|\s)(?:uns|umas|cerca de|mais ou menos|quase|aproximadamente)(?:\s|$)|~/;
const THOUSANDS_GROUPED = /^\d{1,3}(?:\.\d{3})+$/;
const DECIMAL_WITH_POINT = /^\d+\.\d{1,2}$/;

/** Converts "123" + "5" (a 1–2 digit fraction) into cents, using integers. */
function forCents(integer: string, fraction: string): bigint {
  return BigInt(integer) * 100n + BigInt(fraction.padEnd(2, '0'));
}

type Reading = Result<bigint, 'ambiguous' | 'invalid'>;

function parseNumber(t: string): Reading {
  if (!/^[\d.,]+$/.test(t)) return failure('invalid');
  const commas = t.split(',').length - 1;
  if (commas > 1) return failure('invalid');

  if (commas === 1) {
    const [partWhole = '', fraction = ''] = t.split(',');
    if (!/^\d{1,2}$/.test(fraction)) return failure('invalid');
    const integer = partWhole.includes('.')
      ? THOUSANDS_GROUPED.test(partWhole)
        ? partWhole.replaceAll('.', '')
        : null
      : /^\d+$/.test(partWhole)
        ? partWhole
        : null;
    return integer === null ? failure('invalid') : ok(forCents(integer, fraction));
  }

  if (!t.includes('.')) return /^\d+$/.test(t) ? ok(forCents(t, '')) : failure('invalid');
  if (THOUSANDS_GROUPED.test(t)) return ok(forCents(t.replaceAll('.', ''), ''));
  if (DECIMAL_WITH_POINT.test(t)) return failure('ambiguous');
  return failure('invalid');
}

/** Reads an amount in reais written in Brazilian Portuguese. Only accepts values > 0. No floating point. */
export function parseValueBR(text: string): Result<Cents, ErrorReadingValue> {
  const gross = text.trim().toLowerCase();
  if (Imprecise.test(gross)) return failure('imprecise');

  let t = gross.replace(/^r\$\s*/, '');
  let multiplier = 1n;
  const thousand = /^(.+?)\s*mil$/.exec(t);
  if (thousand?.[1] !== undefined) {
    t = thousand[1].trim();
    multiplier = 1000n;
  }

  const reading = parseNumber(t);
  if (!reading.ok) return failure(reading.error);

  const total = reading.value * multiplier;
  if (total <= 0n || total > BigInt(Number.MAX_SAFE_INTEGER)) return failure('invalid');
  return ok(cents(Number(total)));
}
