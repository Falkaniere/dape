import { describe, expect, it } from 'vitest';
import { paymentMethodsOf } from '@/server/use-cases/payment-methods';
import { creditCard } from '../../../../../packages/core/test/projection/helpers';
import { nowSnapshot } from '../../fixtures/now-snapshot';

describe('paymentMethodsOf', () => {
  it('has the active cards first and then the accounts', () => {
    expect(paymentMethodsOf({ ...nowSnapshot, cards: [creditCard(), creditCard('old', { archived: true })] })).toEqual([
      { id: 'card', name: 'Cartão principal', type: 'card' }, { id: 'cc', name: 'Conta Itaú', type: 'account' }, { id: 'reserve', name: 'Reserva', type: 'account' },
    ]);
  });
});
