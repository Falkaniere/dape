import { describe, expect, it } from 'vitest';
import { referenceMonth } from '@dape/core';
import { amountSize, ceilingEstimateInWords, monthName, statementNoun, withoutPaceInWords } from '@/components/now/wording';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot } from '../../fixtures/now-snapshot';

const highlight = getNow(nowSnapshot, TODAY).highlight as StatementHighlight;

describe('now wording', () => {
  it('names the month without the year', () => expect(monthName(referenceMonth('2027-03'))).toBe('março'));
  it('speaks of one statement, or of the ones due together', () => {
    expect(statementNoun(highlight)).toEqual({ one: true, inIt: 'nesta fatura', ofIt: 'desta fatura' });
    const closed = { ...highlight, closedStatements: [{ cardName: 'Inter', amount: highlight.left, dueAt: TODAY, overdue: false, partlyPaid: false }] };
    expect(statementNoun(closed)).toEqual({ one: false, inIt: 'nas faturas de fevereiro', ofIt: 'das faturas de fevereiro' });
  });
  it('says what is estimated and which cards the estimate leaves out', () => {
    expect(ceilingEstimateInWords(highlight)).toBeNull();
    expect(withoutPaceInWords(highlight)).toBeNull();
    expect(withoutPaceInWords({ cardsWithoutPace: ['Inter', 'Itaú'] })).toBe('Sem histórico, Inter e Itaú fica de fora.');
  });
  it('a long amount uses a smaller size', () => expect(amountSize('R$ 1.234,56')).not.toBe(amountSize('R$ 323')));
});

it('a short amount grows on a computer; a long one keeps the size that fits', () => {
  expect(amountSize('R$ 323')).toContain('xl:text-[96px]');
  expect(amountSize('R$ 1.323')).not.toContain('xl:');
  expect(amountSize('−R$ 12.323')).toBe('text-[46px]');
});
