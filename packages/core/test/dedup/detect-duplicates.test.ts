import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { cents } from '../../src/types/brands';
import { detectDuplicates } from '../../src/dedup/detect-duplicates';
import type { Candidate } from '../../src/dedup/detect-duplicates';
import { c, d, tx, installment, R } from '../projection/helpers';

const candidate = (over: Partial<Candidate> = {}): Candidate => ({
  amount: R(8490), date: d('2027-03-13'), accountId: null, cardId: 'cart', source: 'pdf', externalId: null, installment: null, ...over,
});
const manual = tx('manual', { type: 'expense', amount: R(8490), cardId: 'cart', date: d('2027-03-12'), source: 'manual' });

describe('detectDuplicates', () => {
  it('manual 8490 on 12/03 + PDF 8490 on 13/03 on the same card → likely', () => {
    expect(detectDuplicates(candidate(), [manual], [])).toEqual([{ type: 'likely', transactionId: 'manual' }]);
  });
  it('the same on 20/03 → nothing', () => {
    expect(detectDuplicates(candidate({ date: d('2027-03-20') }), [manual], [])).toEqual([]);
  });
  it('±3-day limit: 15/03 is still likely, 16/03 is not', () => {
    expect(detectDuplicates(candidate({ date: d('2027-03-15') }), [manual], [])).toHaveLength(1);
    expect(detectDuplicates(candidate({ date: d('2027-03-16') }), [manual], [])).toEqual([]);
  });
  it('mesma origem + id externo → mesmo_id_externo (certa)', () => {
    const existing = tx('ofx1', { type: 'expense', amount: R(1), accountId: 'cc', date: d('2027-01-01'), source: 'ofx', externalId: 'abc' });
    const r = detectDuplicates(candidate({ source: 'ofx', externalId: 'abc', cardId: null, accountId: 'cc' }), [existing], []);
    expect(r).toContainEqual({ type: 'same_external_id', transactionId: 'ofx1' });
  });
  it('an equal external id in different sources does not count', () => {
    const existing = tx('x', { type: 'expense', amount: R(1), accountId: 'cc', source: 'csv', externalId: 'abc' });
    expect(detectDuplicates(candidate({ source: 'ofx', externalId: 'abc' }), [existing], [])).toEqual([]);
  });
  it('"PARC 03/10" of 18000 with an existing 180000 transaction in 10x → known_installment', () => {
    const tv = tx('tv', { type: 'expense', amount: R(180000), cardId: 'cart', date: d('2027-01-20'), nInstallments: 10 });
    const installments = [installment('tv', 3, 10, 18000, c('2027-04'))];
    const r = detectDuplicates(candidate({ amount: R(18000), installment: { number: 3, total: 10 } }), [tv], installments);
    expect(r).toEqual([{ type: 'known_installment', transactionId: 'tv' }]);
  });
  it('an installment of another number or amount is not known', () => {
    const tv = tx('tv', { type: 'expense', amount: R(180000), cardId: 'cart', nInstallments: 10 });
    const installments = [installment('tv', 3, 10, 18000, c('2027-04'))];
    expect(detectDuplicates(candidate({ amount: R(18000), installment: { number: 4, total: 10 } }), [tv], installments)).toEqual([]);
    expect(detectDuplicates(candidate({ amount: R(17000), installment: { number: 3, total: 10 } }), [tv], installments)).toEqual([]);
  });
  it('different cards → nothing', () => {
    expect(detectDuplicates(candidate({ cardId: 'other' }), [manual], [])).toEqual([]);
  });
  it('account versus card → nothing', () => {
    expect(detectDuplicates(candidate({ cardId: null, accountId: 'cc' }), [manual], [])).toEqual([]);
  });
  it('another installment of a plan with the same date and amount is not likely the same', () => {
    const last = { ...manual, nInstallments: 10 };
    expect(detectDuplicates(candidate({ installment: { number: 9, total: 10 } }), [last], [])).toEqual([]);
    expect(detectDuplicates(candidate(), [last], [])).toHaveLength(1);
  });

  it('the description is not part of the rule', () => {
    const other = { ...manual, id: 'outra', description: 'completamente diferente' };
    expect(detectDuplicates(candidate(), [other], [])).toEqual([{ type: 'likely', transactionId: 'outra' }]);
  });

  it('property: different amounts never produce likely', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: -3, max: 3 }), (a, b, deviation) => {
        fc.pre(a !== b);
        const existing = tx('e', { type: 'expense', amount: cents(a), cardId: 'cart', date: d('2027-03-12') });
        const day = String(12 + deviation).padStart(2, '0');
        const r = detectDuplicates(candidate({ amount: cents(b), date: d(`2027-03-${day}`) }), [existing], []);
        return r.every((x) => x.type !== 'likely');
      }),
      { numRuns: 1000 },
    );
  });
});
