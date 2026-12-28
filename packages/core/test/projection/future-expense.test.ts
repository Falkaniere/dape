import { describe, expect, it } from 'vitest';
import { cents, civilDate, project } from '../../src/index';
import type { Snapshot } from '../../src/index';

const snapshot: Snapshot = {
  accounts: [{ id: 'cc', name: 'Conta', type: 'checking', inCash: true, inPosition: true }],
  reportedBalances: [{ accountId: 'cc', debtId: null, date: civilDate('2027-01-05'), amount: cents(10000) }],
  cards: [], statements: [], installments: [], bills: [], incomes: [], receivables: [], debts: [],
  transactions: [{
    id: 't', type: 'expense', amount: cents(500000), totalAmount: cents(500000), date: civilDate('2027-02-10'), accountId: 'cc', cardId: null,
    destinationAccountId: null, statementId: null, debtId: null, billId: null, referenceMonth: null, incomeId: null, receivableId: null,
    reversedId: null, nInstallments: 1, source: 'manual', externalId: null, description: 'Última parcela', category: null, counterpart: null,
  }],
};

describe('a single expense dated in a later month', () => {
  it('already weighs on the position, so there is no false exit month', () => {
    const p = project(snapshot, civilDate('2027-01-05'), { dailySpending: cents(0), surplusStrategy: 'avalanche' });
    if (p.type !== 'complete') throw new Error('incomplete');
    expect(p.steps[0]).toMatchObject({ monthEndCash: 10000, monthEndPosition: -490000 });
    expect(p.steps[1]).toMatchObject({ monthEndCash: -490000, monthEndPosition: -490000 });
    expect(p.exitMonth).toBeNull();
  });
});
