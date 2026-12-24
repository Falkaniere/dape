import type { ItemAPagar } from '@/server/use-cases/get-accounts-payable';

const WEEK_DAYS: Record<ItemAPagar['weekDay'], string> = {
  dom: 'domingo', seg: 'segunda', ter: 'terça', qua: 'quarta', qui: 'quinta', sex: 'sexta', 'sáb': 'sábado',
};
const SOON_DAYS = 3;

/** "hoje", "amanhã", "sexta" (within the week) or "dia 21". */
export function dueInWords({ daysLeft, day, weekDay }: Pick<ItemAPagar, 'daysLeft' | 'day' | 'weekDay'>): string {
  if (daysLeft === 0) return 'hoje';
  if (daysLeft === 1) return 'amanhã';
  return daysLeft > 1 && daysLeft < 7 ? WEEK_DAYS[weekDay] : `dia ${day}`;
}

/** Badge of a bill about to be due; `null` when it is overdue (it has its own group) or still far. */
export function dueSoon(daysLeft: number): string | null {
  if (daysLeft < 0 || daysLeft > SOON_DAYS) return null;
  if (daysLeft === 0) return 'vence hoje';
  return daysLeft === 1 ? 'vence amanhã' : `vence em ${daysLeft} dias`;
}
