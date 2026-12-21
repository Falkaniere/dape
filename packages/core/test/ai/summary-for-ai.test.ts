import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { cents } from '../../src/types/brands';
import { sameNumber, numbersCanonical } from '../../src/ai/numbers-canonical';
import { monthBySpelledOut, summaryProjection, summarySimulation } from '../../src/ai/summary-for-ai';
import { project } from '../../src/projection/project';
import { simulatePurchase } from '../../src/projection/simulate-purchase';
import { snapshotArbitrary, Today } from '../properties/generators';
import { d, snapshotEmpty, checkingAccount } from '../projection/helpers';
import { golden01, golden02 } from '../projection/goldens';

const params = (g: number) => ({ spendingDaily: cents(g), strategySurplus: 'avalanche' as const });

describe('monthBySpelledOut', () => {
  it('maio de 2027', () => expect(monthBySpelledOut('2027-05' as never)).toBe('maio de 2027'));
  it('março de 2027', () => expect(monthBySpelledOut('2027-03' as never)).toBe('março de 2027'));
});

describe('summaryProjection', () => {
  it('with an exit: the month\'s sentence and values formatted by the core', () => {
    const r = summaryProjection(project(golden01(), d('2027-01-01'), params(5000)), d('2027-01-01'));
    expect(r.text).toContain('Você sai do buraco em fevereiro de 2027.');
    expect(r.text).toContain('R$ 1.390,00');
    expect(r.text).toContain('R$ 1.090,00');
    expect(r.numbers).toEqual(expect.arrayContaining([{ type: 'period', c: '2027-02' }, { type: 'value', cents: 139000 }]));
  });
  it('a growing debt: says there is no exit month', () => {
    const s = golden02();
    s.incomes = [];
    const r = summaryProjection(project(s, d('2027-03-01'), { ...params(3000), horizonMonths: 24 }), d('2027-03-01'));
    expect(r.text).toContain('dívida cresce');
    expect(r.text).not.toContain('Você sai do buraco');
  });
  it('months with negative cash are listed', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), value: cents(0) });
    const r = summaryProjection(project(s, d('2027-01-01'), { ...params(100), horizonMonths: 3 }), d('2027-01-01'));
    expect(r.text).toContain('O caixa fica negativo em janeiro de 2027');
  });
  it('incomplete: lists what is missing, without an invented number', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    const r = summaryProjection(project(s, d('2027-01-01'), params(0)), d('2027-01-01'));
    expect(r.text).toBe('Faltam dados para calcular: Qual é o saldo de Conta Itaú?');
    expect(r.numbers).toEqual([]);
  });
  it('property: every number in the text reappears in numbersCanonical(text)', async () => {
    await fc.assert(
      fc.property(snapshotArbitrary, fc.integer({ min: 0, max: 10_000 }), (s, g) => {
        const r = summaryProjection(project(s, Today, { ...params(g), horizonMonths: 24 }), Today);
        const text = numbersCanonical(r.text, Today);
        return r.numbers.length === text.length && r.numbers.every((n) => text.some((m) => sameNumber(n, m)));
      }),
      { numRuns: 300 },
    );
  });
});

describe('summarySimulation', () => {
  const purchase = { value: cents(180000), nInstallments: 10, rate: null, method: { cardId: 'cart' }, date: d('2027-01-20') };
  const base = () => {
    const s = golden01();
    s.cards.push({ id: 'cart', name: 'Itaú', dayClosing: 3, dayDueDate: 10, accountPaymentId: 'cc' });
    return s;
  };
  it('compares before and after and suggests the daily limit', () => {
    const r = summarySimulation(simulatePurchase(base(), d('2027-01-01'), params(5000), purchase), d('2027-01-01'));
    expect(r.text).toContain('fevereiro de 2027');
    expect(r.text).toContain('R$ 23,89');
    expect(r.numbers.length).toBeGreaterThan(0);
  });
  it('incomplete', () => {
    const s = base();
    s.balancesProvided = [];
    const r = summarySimulation(simulatePurchase(s, d('2027-01-01'), params(5000), purchase), d('2027-01-01'));
    expect(r.text).toBe('Faltam dados para simular esta compra.');
  });
});

