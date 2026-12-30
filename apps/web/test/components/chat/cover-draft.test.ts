import { describe, expect, it } from 'vitest';
import { cents, referenceMonth } from '@dape/core';
import { coverDraft } from '@/components/chat/cover-draft';

const month = referenceMonth('2027-02');

describe('coverDraft', () => {
  it('writes the question about what passed the ceiling, and says it is not sent yet', () => {
    expect(coverDraft(cents(-40700), month)).toEqual({
      text: 'Como cubro R$ 407 em fevereiro?',
      note: 'A fatura passou R$ 407 do teto. A pergunta já está escrita: envie assim ou mude antes.',
    });
  });
  it('writes nothing within the ceiling or while it cannot be calculated', () => {
    expect(coverDraft(cents(0), month)).toBeNull();
    expect(coverDraft(null, month)).toBeNull();
    expect(coverDraft(cents(-1), null)).toBeNull();
  });
});
