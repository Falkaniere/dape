import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import { statementMonthOf } from '@/server/ai/extraction/lines-for-proposals';
import type { Extraction } from '@/server/ai/extraction/extraction-schema';

const doc = (document_type: Extraction['document_type'], due_date_text: string | null) => ({ document_type, due_date_text }) as Extraction;
const today = civilDate('2027-01-05');

describe('statementMonthOf', () => {
  it('is the month of the due date printed on a card statement', () => {
    expect(statementMonthOf(doc('card_statement', '10/01/2027'), today)).toBe('2027-01');
  });

  it('takes the year closest to today when the date has none', () => {
    expect(statementMonthOf(doc('card_statement', '10/01'), today)).toBe('2027-01');
    expect(statementMonthOf(doc('card_statement', '28/12'), today)).toBe('2026-12');
  });

  it('is null for other documents and for an unreadable due date', () => {
    expect(statementMonthOf(doc('account_bank_statement', '10/01/2027'), today)).toBeNull();
    expect(statementMonthOf(doc('card_statement', null), today)).toBeNull();
    expect(statementMonthOf(doc('card_statement', 'em breve'), today)).toBeNull();
  });
});
