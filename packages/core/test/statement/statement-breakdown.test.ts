import { describe, expect, it } from 'vitest';
import { statementBreakdown } from '../../src/statement/statement-breakdown';
import type { StatementLine } from '../../src/statement/statement-lines';
import { R, c } from '../projection/helpers';

const line = (kind: StatementLine['kind'], amount: number, counterpart: string | null = null): StatementLine => ({
  transactionId: 't', cardId: 'card', referenceMonth: c('2027-02'), amount: R(amount), kind, category: null, counterpart,
});

describe('statementBreakdown', () => {
  it('separates spending, installments and what belongs to other people, and adds everything up', () => {
    expect(statementBreakdown([line('spending', 2512), line('installment', 1128), line('third_party', 240, 'Irmão')])).toEqual({
      spending: 2512, installments: 1128, thirdParties: [{ counterpart: 'Irmão', amount: 240 }], thirdPartyTotal: 240, total: 3880,
    });
  });
  it('groups by person, largest first', () => {
    const r = statementBreakdown([line('third_party', 10, 'Ana'), line('third_party', 50, 'Bia'), line('third_party', 20, 'Ana')]);
    expect(r.thirdParties).toEqual([{ counterpart: 'Bia', amount: 50 }, { counterpart: 'Ana', amount: 30 }]);
  });
  it('without lines everything is zero', () => {
    expect(statementBreakdown([])).toEqual({ spending: 0, installments: 0, thirdParties: [], thirdPartyTotal: 0, total: 0 });
  });
});
