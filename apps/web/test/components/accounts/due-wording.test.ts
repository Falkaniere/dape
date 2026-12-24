import { describe, expect, it } from 'vitest';
import { dueInWords, dueSoon } from '@/components/accounts/due-wording';

describe('due wording', () => {
  it('names the day: today, tomorrow, weekday within the week, then the day of the month', () => {
    const at = (daysLeft: number) => dueInWords({ daysLeft, day: 21, weekDay: 'seg' });
    expect([at(0), at(1), at(5), at(6), at(7)]).toEqual(['hoje', 'amanhã', 'segunda', 'segunda', 'dia 21']);
  });
  it('an overdue bill is told by its day', () => {
    expect(dueInWords({ daysLeft: -2, day: 3, weekDay: 'dom' })).toBe('dia 3');
  });
  it('flags only the next three days', () => {
    expect([-1, 0, 1, 2, 3, 4].map(dueSoon)).toEqual([null, 'vence hoje', 'vence amanhã', 'vence em 2 dias', 'vence em 3 dias', null]);
  });
});
