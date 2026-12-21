import { ppm } from '../types/brands';
import type { Ppm } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';

type InterestError = 'period_not_supported' | 'invalid';

const WITHOUT_INTEREST = /^(sem juros|0\s*juros)$/;
const PERCENTAGE = /^(\d+)(?:[.,](\d{1,4}))?\s*(?:%|por cento)\s*(.*)$/;
const MONTHLY_PERIOD = /^(?:ao m[eê]s|a\.?\s?m\.?|mensal|por m[eê]s)$/;
const YEARLY_PERIOD = /^(?:ao ano|a\.?\s?a\.?|anual|por ano)$/;

/** Reads "2% ao mês" → ppm. Only the monthly period is supported; the rest is an explicit error. */
export function parseInterestText(text: string): Result<Ppm | null, InterestError> {
  const t = text.trim().toLowerCase();
  if (WITHOUT_INTEREST.test(t)) return ok(null);

  const m = PERCENTAGE.exec(t);
  if (!m) return failure('invalid');
  const period = (m[3] ?? '').trim();
  if (YEARLY_PERIOD.test(period)) return failure('period_not_supported');
  if (!MONTHLY_PERIOD.test(period)) return failure('invalid');

  const amount = Number(m[1]) * 10_000 + Number((m[2] ?? '').padEnd(4, '0'));
  return ok(amount === 0 ? null : ppm(amount));
}
