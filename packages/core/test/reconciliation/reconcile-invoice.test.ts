import { describe, expect, it } from 'vitest';
import { reconcileInvoice } from '../../src/reconciliation/reconcile-invoice';
import { c, checkingAccount, d, entry, R, snapshotEmpty } from '../projection/helpers';

function withInvoice(totalProvided: number | null) {
  const s = snapshotEmpty();
  s.accounts.push(checkingAccount('cc'));
  s.cards.push({ id: 'cart', name: 'Itaú', dayClosing: 3, dayDueDate: 10, accountPaymentId: 'cc' });
  s.invoices.push({ id: 'f-mar', cardId: 'cart', period: c('2027-03'), closesAt: d('2027-03-03'), dueAt: d('2027-03-10'), totalProvided: totalProvided === null ? null : R(totalProvided) });
  s.entries.push(entry('a', { type: 'expense', value: R(30000), cardId: 'cart', date: d('2027-02-10') }));
  s.entries.push(entry('b', { type: 'expense', value: R(18000), cardId: 'cart', date: d('2027-02-15') }));
  s.entries.push(entry('fora', { type: 'expense', value: R(99999), cardId: 'cart', date: d('2027-03-20') }));
  return s;
}

describe('reconcileInvoice', () => {
  it('reported 50000 and computed 48000 → difference 2000', () => {
    expect(reconcileInvoice('f-mar', withInvoice(50000))).toEqual({ computed: 48000, provided: 50000, difference: 2000 });
  });
  it('without a reported total: null difference', () => {
    expect(reconcileInvoice('f-mar', withInvoice(null))).toEqual({ computed: 48000, provided: null, difference: null });
  });
  it('reported less than computed: negative difference', () => {
    expect(reconcileInvoice('f-mar', withInvoice(47000)).difference).toBe(-1000);
  });
  it('a reversal on the same invoice reduces the computed total', () => {
    const s = withInvoice(null);
    s.entries.push(entry('e', { type: 'reversal', value: R(8000), cardId: 'cart', reversesId: 'a', date: d('2027-02-20') }));
    expect(reconcileInvoice('f-mar', s).computed).toBe(40000);
  });
  it('fatura desconhecida → zeros', () => {
    expect(reconcileInvoice('not-exists', withInvoice(1))).toEqual({ computed: 0, provided: null, difference: null });
  });
});
