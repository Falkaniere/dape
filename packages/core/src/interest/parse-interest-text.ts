import { ppm } from '../types/brands';
import type { Ppm } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';

type ErrorInterest = 'period_not_supported' | 'invalid';

const WITHOUT_INTEREST = /^(sem juros|0\s*juros)$/;
const Percent = /^(\d+)(?:[.,](\d{1,4}))?\s*(?:%|por cento)\s*(.*)$/;
const PERIOD_MONTHLY = /^(?:ao m[eê]s|a\.?\s?m\.?|mensal|por m[eê]s)$/;
const PERIOD_YEARLY = /^(?:ao ano|a\.?\s?a\.?|anual|por ano)$/;

/** Reads "2% ao mês" → ppm. Only the monthly period is supported; the rest is an explicit error. */
export function parseInterestText(text: string): Result<Ppm | null, ErrorInterest> {
  const t = text.trim().toLowerCase();
  if (WITHOUT_INTEREST.test(t)) return ok(null);

  const m = Percent.exec(t);
  if (!m) return failure('invalid');
  const period = (m[3] ?? '').trim();
  if (PERIOD_YEARLY.test(period)) return failure('period_not_supported');
  if (!PERIOD_MONTHLY.test(period)) return failure('invalid');

  const value = Number(m[1]) * 10_000 + Number((m[2] ?? '').padEnd(4, '0'));
  return ok(value === 0 ? null : ppm(value));
}
