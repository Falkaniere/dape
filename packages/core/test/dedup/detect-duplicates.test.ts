import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { cents } from '../../src/types/brands';
import { detectDuplicates } from '../../src/dedup/detect-duplicates';
import type { Candidate } from '../../src/dedup/detect-duplicates';
import { c, d, entry, installment, R } from '../projection/helpers';

const candidate = (about: Partial<Candidate> = {}): Candidate => ({
  value: R(8490), date: d('2027-03-13'), accountId: null, cardId: 'cart', source: 'pdf', idExternal: null, installment: null, ...about,
});
const manual = entry('manual', { type: 'expense', value: R(8490), cardId: 'cart', date: d('2027-03-12'), source: 'manual' });

describe('detectDuplicates', () => {
  it('manual 8490 on 03/12 + PDF 8490 on 03/13 on the same card → probable', () => {
    expect(detectDuplicates(candidate(), [manual], [])).toEqual([{ type: 'likely', entryId: 'manual' }]);
  });
  it('the same on 03/20 → nothing', () => {
    expect(detectDuplicates(candidate({ date: d('2027-03-20') }), [manual], [])).toEqual([]);
  });
  it('±3 day limit: 03/15 is still probable, 03/16 is not', () => {
    expect(detectDuplicates(candidate({ date: d('2027-03-15') }), [manual], [])).toHaveLength(1);
    expect(detectDuplicates(candidate({ date: d('2027-03-16') }), [manual], [])).toEqual([]);
  });
  it('same source + external id → same_id_external (certain)', () => {
    const existing = entry('ofx1', { type: 'expense', value: R(1), accountId: 'cc', date: d('2027-01-01'), source: 'ofx', idExternal: 'abc' });
    const r = detectDuplicates(candidate({ source: 'ofx', idExternal: 'abc', cardId: null, accountId: 'cc' }), [existing], []);
    expect(r).toContainEqual({ type: 'same_id_external', entryId: 'ofx1' });
  });
  it('an equal external id from different sources does not count', () => {
    const existing = entry('x', { type: 'expense', value: R(1), accountId: 'cc', source: 'csv', idExternal: 'abc' });
    expect(detectDuplicates(candidate({ source: 'ofx', idExternal: 'abc' }), [existing], [])).toEqual([]);
  });
  it('"PARC 03/10" of 18000 with an existing 180000 entry in 10x → installment_known', () => {
    const tv = entry('tv', { type: 'expense', value: R(180000), cardId: 'cart', date: d('2027-01-20'), nInstallments: 10 });
    const installments = [installment('tv', 3, 10, 18000, c('2027-04'))];
    const r = detectDuplicates(candidate({ value: R(18000), installment: { number: 3, total: 10 } }), [tv], installments);
    expect(r).toEqual([{ type: 'installment_known', entryId: 'tv' }]);
  });
  it('an installment of another number or value is not known', () => {
    const tv = entry('tv', { type: 'expense', value: R(180000), cardId: 'cart', nInstallments: 10 });
    const installments = [installment('tv', 3, 10, 18000, c('2027-04'))];
    expect(detectDuplicates(candidate({ value: R(18000), installment: { number: 4, total: 10 } }), [tv], installments)).toEqual([]);
    expect(detectDuplicates(candidate({ value: R(17000), installment: { number: 3, total: 10 } }), [tv], installments)).toEqual([]);
  });
  it('different cards → nothing', () => {
    expect(detectDuplicates(candidate({ cardId: 'other' }), [manual], [])).toEqual([]);
  });
  it('account versus card → nothing', () => {
    expect(detectDuplicates(candidate({ cardId: null, accountId: 'cc' }), [manual], [])).toEqual([]);
  });
  it('the description is not part of the rule', () => {
    const other = { ...manual, id: 'other', description: 'completamente diferente' };
    expect(detectDuplicates(candidate(), [other], [])).toEqual([{ type: 'likely', entryId: 'other' }]);
  });

  it('property: different values never generate probable', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: -3, max: 3 }), (a, b, deviation) => {
        fc.pre(a !== b);
        const existing = entry('e', { type: 'expense', value: cents(a), cardId: 'cart', date: d('2027-03-12') });
        const day = String(12 + deviation).padStart(2, '0');
        const r = detectDuplicates(candidate({ value: cents(b), date: d(`2027-03-${day}`) }), [existing], []);
        return r.every((x) => x.type !== 'likely');
      }),
      { numRuns: 1000 },
    );
  });
});
